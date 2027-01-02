import "server-only";

import { randomBytes } from "node:crypto";
import { user } from "@eslee/db/auth-schema";
import { EvenEntry, EvenGroup, EvenMember, EvenShare } from "@eslee/db/even";
import { TRPCError } from "@trpc/server";
import { and, asc, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { Net } from "@/lib/balances";
import type { Database } from "@/server/database";
import type { PhotoStore } from "@/server/photo-store";
import { dropFiles, takePhotosOf } from "@/server/photos";

export type MemberRow = typeof EvenMember.$inferSelect;
export type Me = MemberRow & { userId: string };

/** The most people one group can hold. */
export const MAX_PEOPLE = 50;
/** The most groups one account can be in. */
const MAX_GROUPS = 100;

export const newInviteToken = () => randomBytes(16).toString("base64url");

export async function findMembership(
  db: Database,
  groupId: string,
  userId: string,
): Promise<Me | null> {
  const [me] = await db
    .select()
    .from(EvenMember)
    .where(
      and(
        eq(EvenMember.groupId, groupId),
        eq(EvenMember.userId, userId),
        isNull(EvenMember.removedAt),
      ),
    );
  return me ? { ...me, userId } : null;
}

/** Everyone who is or was in the group, in the order they were added. */
export function membersOf(db: Database, groupId: string): Promise<MemberRow[]> {
  return db
    .select()
    .from(EvenMember)
    .where(eq(EvenMember.groupId, groupId))
    .orderBy(asc(EvenMember.position));
}

export type GroupNets = Map<string, Map<string, Net[]>>;

/** Who is up and who is down, by group and then by currency. People who are even are left out. */
export async function netsOf(db: Database, groupIds: string[]): Promise<GroupNets> {
  const nets: GroupNets = new Map();
  if (groupIds.length === 0) return nets;
  const net = sql<string>`sum(coalesce(${EvenShare.paid}, 0) - coalesce(${EvenShare.owed}, 0))`;
  const rows = await db
    .select({
      groupId: EvenEntry.groupId,
      currency: EvenEntry.currency,
      memberId: EvenShare.memberId,
      net,
    })
    .from(EvenShare)
    .innerJoin(EvenEntry, eq(EvenEntry.id, EvenShare.entryId))
    .innerJoin(EvenMember, eq(EvenMember.id, EvenShare.memberId))
    .where(and(inArray(EvenEntry.groupId, groupIds), isNull(EvenEntry.deletedAt)))
    .groupBy(EvenEntry.groupId, EvenEntry.currency, EvenShare.memberId, EvenMember.position)
    .having(sql`${net} <> 0`)
    .orderBy(asc(EvenEntry.currency), asc(EvenMember.position));
  for (const row of rows) {
    const group = nets.get(row.groupId) ?? new Map<string, Net[]>();
    const currency = group.get(row.currency) ?? [];
    currency.push({ memberId: row.memberId, net: Number(row.net) });
    group.set(row.currency, currency);
    nets.set(row.groupId, group);
  }
  return nets;
}

/** Holds the group still while its people change, so two admins cannot both leave at once. */
async function lockGroup(tx: Database, groupId: string) {
  await tx
    .select({ id: EvenGroup.id })
    .from(EvenGroup)
    .where(eq(EvenGroup.id, groupId))
    .for("update");
  return (await membersOf(tx, groupId)).filter((member) => !member.removedAt);
}

/**
 * The same, for what only an admin may do. Another admin can have taken that right away
 * since the request came in, so it is checked again once nobody else can change it.
 */
export async function lockAsAdmin(tx: Database, me: Me) {
  const people = await lockGroup(tx, me.groupId);
  if (!people.some((person) => person.id === me.id && person.isAdmin)) throw notAdmin();
  return people;
}

export const notAdmin = () =>
  new TRPCError({ code: "FORBIDDEN", message: "Only an admin can do that." });

const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export async function addPerson(db: Database, groupId: string, name: string) {
  return db.transaction(async (tx) => {
    const people = await lockGroup(tx, groupId);
    if (people.some((person) => sameName(person.name, name)))
      throw new TRPCError({ code: "BAD_REQUEST", message: `${name} is already here.` });
    requireRoom(people);
    const [added] = await tx
      .insert(EvenMember)
      .values({ groupId, name })
      .returning({ id: EvenMember.id });
    return added;
  });
}

function requireRoom(people: MemberRow[]) {
  if (people.length >= MAX_PEOPLE)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A group can have ${MAX_PEOPLE} people at most.`,
    });
}

/** Called before an account starts or joins one more group. */
export async function requireFewGroups(tx: Database, userId: string) {
  const mine = await tx
    .select({ id: EvenMember.id })
    .from(EvenMember)
    .where(eq(EvenMember.userId, userId));
  if (mine.length >= MAX_GROUPS)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `You can be in ${MAX_GROUPS} groups at most.`,
    });
}

/**
 * Takes somebody out. Their name, expenses and balance stay. If they could open the
 * group, its invite link changes too, or the old one would let them straight back in.
 */
export async function removePerson(db: Database, me: Me, memberId: string) {
  if (memberId === me.id)
    throw new TRPCError({ code: "BAD_REQUEST", message: "Leave the group instead." });
  await db.transaction(async (tx) => {
    const person = find(await lockAsAdmin(tx, me), memberId);
    await takeOut(tx, person.id);
    if (person.userId) await newInvite(tx, me.groupId);
  });
}

const takeOut = (tx: Database, memberId: string) =>
  tx
    .update(EvenMember)
    .set({ removedAt: new Date(), userId: null, isAdmin: false })
    .where(eq(EvenMember.id, memberId));

/** Puts a removed name back in the list, for its owner to take again with the invite link. */
export async function returnPerson(db: Database, me: Me, memberId: string) {
  await db.transaction(async (tx) => {
    requireRoom(await lockAsAdmin(tx, me));
    const back = await tx
      .update(EvenMember)
      .set({ removedAt: null, joinedAt: null })
      .where(
        and(
          eq(EvenMember.id, memberId),
          eq(EvenMember.groupId, me.groupId),
          isNotNull(EvenMember.removedAt),
        ),
      )
      .returning({ id: EvenMember.id });
    if (back.length === 0) throw notHere();
  });
}

export async function setAdmin(db: Database, me: Me, memberId: string, isAdmin: boolean) {
  await db.transaction(async (tx) => {
    const people = await lockAsAdmin(tx, me);
    const person = find(people, memberId);
    if (isAdmin && !person.userId)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: `${person.name} has to join before they can be an admin.`,
      });
    if (!isAdmin && !people.some((other) => other.isAdmin && other.id !== memberId))
      throw new TRPCError({ code: "BAD_REQUEST", message: "A group needs at least one admin." });
    await tx.update(EvenMember).set({ isAdmin }).where(eq(EvenMember.id, memberId));
  });
}

export async function replaceInvite(db: Database, me: Me) {
  return db.transaction(async (tx) => {
    await lockAsAdmin(tx, me);
    return newInvite(tx, me.groupId);
  });
}

async function newInvite(tx: Database, groupId: string) {
  const inviteToken = newInviteToken();
  await tx.update(EvenGroup).set({ inviteToken }).where(eq(EvenGroup.id, groupId));
  return { inviteToken };
}

/** Returns false, and changes nothing, when nobody else can open the group. */
async function tryToLeave(tx: Database, me: Me): Promise<boolean> {
  const others = (await lockGroup(tx, me.groupId)).filter(
    (person) => person.id !== me.id && person.userId,
  );
  const [next] = [...others].sort(
    (a, b) => (a.joinedAt?.getTime() ?? 0) - (b.joinedAt?.getTime() ?? 0),
  );
  if (!next) return false;
  await takeOut(tx, me.id);
  // A group always has an admin: the person who has been in it the longest takes over.
  if (!others.some((person) => person.isAdmin))
    await tx.update(EvenMember).set({ isAdmin: true }).where(eq(EvenMember.id, next.id));
  return true;
}

export async function leaveGroup(db: Database, me: Me) {
  await db.transaction(async (tx) => {
    if (!(await tryToLeave(tx, me)))
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "Nobody else can open this group, so delete it instead.",
      });
  });
}

export async function renameAccount(db: Database, userId: string, name: string) {
  await db.transaction(async (tx) => {
    await tx.update(user).set({ name }).where(eq(user.id, userId));
    await tx.update(EvenMember).set({ name }).where(eq(EvenMember.userId, userId));
  });
}

/** The name stays in shared groups, so their expenses still add up. Groups nobody else can open go. */
export async function deleteAccount(db: Database, store: PhotoStore | null, userId: string) {
  const photos = await db.transaction(async (tx) => {
    const memberships = await tx
      .select()
      .from(EvenMember)
      .where(eq(EvenMember.userId, userId))
      .orderBy(asc(EvenMember.groupId));
    const deleted: string[] = [];
    for (const membership of memberships)
      if (!(await tryToLeave(tx, { ...membership, userId }))) deleted.push(membership.groupId);
    // `tryToLeave` has locked each of these groups, so no photo comes into them now.
    const photos = await takePhotosOf(tx, deleted);
    if (deleted.length > 0) await tx.delete(EvenGroup).where(inArray(EvenGroup.id, deleted));
    await tx.delete(user).where(eq(user.id, userId));
    return photos;
  });
  await dropFiles(store, photos);
}

/** What the invite page shows. The names still free are only for people who are signed in. */
export async function readInvite(db: Database, token: string, userId: string | null) {
  const [group] = await db
    .select({ id: EvenGroup.id, name: EvenGroup.name })
    .from(EvenGroup)
    .where(eq(EvenGroup.inviteToken, token));
  if (!group)
    throw new TRPCError({ code: "NOT_FOUND", message: "This invite link does not work any more." });
  const people = (await membersOf(db, group.id)).filter((person) => !person.removedAt);
  const joined = userId !== null && people.some((person) => person.userId === userId);
  return {
    name: group.name,
    peopleCount: people.length,
    free: userId
      ? people.filter((person) => !person.userId).map(({ id, name }) => ({ id, name }))
      : [],
    // Only somebody already in the group learns its address.
    groupId: joined ? group.id : null,
  };
}

/** Joins as one of the free names, or as somebody new. Doing it twice changes nothing. */
export async function joinGroup(
  db: Database,
  account: { id: string; name: string },
  token: string,
  memberId: string | null,
) {
  return db.transaction(async (tx) => {
    const [group] = await tx
      .select({ id: EvenGroup.id })
      .from(EvenGroup)
      .where(eq(EvenGroup.inviteToken, token))
      .for("update");
    if (!group)
      throw new TRPCError({
        code: "NOT_FOUND",
        message: "This invite link does not work any more.",
      });
    const people = (await membersOf(tx, group.id)).filter((person) => !person.removedAt);
    if (people.some((person) => person.userId === account.id)) return { groupId: group.id };
    await requireFewGroups(tx, account.id);

    const joining = {
      userId: account.id,
      name: account.name,
      joinedAt: new Date(),
      isAdmin: !people.some((person) => person.isAdmin),
    };
    if (memberId === null) {
      requireRoom(people);
      await tx.insert(EvenMember).values({ groupId: group.id, ...joining });
      return { groupId: group.id };
    }
    const person = find(people, memberId);
    if (person.userId)
      throw new TRPCError({
        code: "CONFLICT",
        message: `Somebody already joined as ${person.name}.`,
      });
    await tx.update(EvenMember).set(joining).where(eq(EvenMember.id, memberId));
    return { groupId: group.id };
  });
}

function find(people: MemberRow[], memberId: string): MemberRow {
  const person = people.find(({ id }) => id === memberId);
  if (!person) throw notHere();
  return person;
}

const notHere = () =>
  new TRPCError({ code: "NOT_FOUND", message: "That person is not in this group." });

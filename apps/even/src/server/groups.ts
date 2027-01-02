import "server-only";

import { EvenEntry, EvenGroup, EvenMember } from "@eslee/db/even";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { type Net, transfersFor } from "@/lib/balances";
import type { Database } from "@/server/database";
import { listDeleted, listEntries } from "@/server/entries";
import {
  lockAsAdmin,
  MAX_PEOPLE,
  type Me,
  type MemberRow,
  membersOf,
  netsOf,
  newInviteToken,
  requireFewGroups,
} from "@/server/members";
import type { PhotoStore } from "@/server/photo-store";
import { dropFiles, takePhotosOf } from "@/server/photos";

export type Person = {
  id: string;
  name: string;
  isYou: boolean;
  isAdmin: boolean;
  /** Has an account and can open the group. */
  hasJoined: boolean;
  isRemoved: boolean;
};

const person = (member: MemberRow, userId: string): Person => ({
  id: member.id,
  name: member.name,
  isYou: member.userId === userId,
  isAdmin: member.isAdmin,
  hasJoined: member.userId !== null,
  isRemoved: member.removedAt !== null,
});

/** One currency's balance in one group, and the payments that settle it. */
const settlement = (currency: string, nets: Net[], myId: string) => ({
  currency,
  net: nets.find(({ memberId }) => memberId === myId)?.net ?? 0,
  /** The largest balance either way, which sets how far the bubble moves. */
  furthest: Math.max(0, ...nets.map(({ net }) => Math.abs(net))),
  transfers: transfersFor(nets),
});

export async function createGroup(
  db: Database,
  account: { id: string; name: string },
  input: { name: string; currency: string; people: string[] },
) {
  const people = input.people.filter(
    (name, index, all) =>
      name.toLowerCase() !== account.name.toLowerCase() &&
      all.findIndex((other) => other.toLowerCase() === name.toLowerCase()) === index,
  );
  if (people.length >= MAX_PEOPLE)
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `A group can have ${MAX_PEOPLE} people at most.`,
    });
  return db.transaction(async (tx) => {
    await requireFewGroups(tx, account.id);
    const [group] = await tx
      .insert(EvenGroup)
      .values({ name: input.name, currency: input.currency, inviteToken: newInviteToken() })
      .returning({ id: EvenGroup.id });
    if (!group) throw new Error("The group was not created");
    await tx.insert(EvenMember).values([
      {
        groupId: group.id,
        userId: account.id,
        name: account.name,
        isAdmin: true,
        joinedAt: new Date(),
      },
      ...people.map((name) => ({ groupId: group.id, name })),
    ]);
    return group;
  });
}

/** Every group you are in, the one used last first, with the payments that involve you. */
export async function listGroups(db: Database, userId: string) {
  const mine = await db
    .select({ memberId: EvenMember.id, id: EvenGroup.id, name: EvenGroup.name })
    .from(EvenMember)
    .innerJoin(EvenGroup, eq(EvenGroup.id, EvenMember.groupId))
    .where(and(eq(EvenMember.userId, userId), isNull(EvenMember.removedAt)))
    .orderBy(
      desc(
        sql`greatest(${EvenGroup.createdAt}, (select max(${EvenEntry.createdAt}) from ${EvenEntry} where ${EvenEntry.groupId} = ${EvenGroup.id}))`,
      ),
    );
  const ids = mine.map((group) => group.id);
  const [nets, members] = await Promise.all([
    netsOf(db, ids),
    ids.length === 0 ? [] : db.select().from(EvenMember).where(inArray(EvenMember.groupId, ids)),
  ]);
  const names = new Map(members.map((member) => [member.id, member.name]));

  const totals = new Map<string, { owed: number; owe: number }>();
  const groups = mine.map(({ memberId, ...group }) => {
    const payments = [...(nets.get(group.id) ?? [])].flatMap(([currency, people]) =>
      transfersFor(people)
        .filter(({ from, to }) => from === memberId || to === memberId)
        .map(({ from, to, amount }) => ({
          currency,
          amount,
          youPay: from === memberId,
          you: memberId,
          other: from === memberId ? to : from,
          name: names.get(from === memberId ? to : from) ?? "",
        })),
    );
    for (const { currency, amount, youPay } of payments) {
      const total = totals.get(currency) ?? { owed: 0, owe: 0 };
      if (youPay) total.owe += amount;
      else total.owed += amount;
      totals.set(currency, total);
    }
    return { ...group, payments };
  });
  return {
    groups,
    totals: [...totals]
      .map(([currency, total]) => ({ currency, ...total }))
      .sort((a, b) => a.currency.localeCompare(b.currency)),
  };
}

export async function readGroup(db: Database, me: Me, count: number) {
  const [[group], members, nets, { entries, hasOlder }] = await Promise.all([
    db.select().from(EvenGroup).where(eq(EvenGroup.id, me.groupId)),
    membersOf(db, me.groupId),
    netsOf(db, [me.groupId]),
    listEntries(db, me.groupId, count),
  ]);
  if (!group) throw new TRPCError({ code: "NOT_FOUND", message: "You cannot open this group." });
  return {
    id: group.id,
    name: group.name,
    currency: group.currency,
    people: members.map((member) => person(member, me.userId)),
    settlements: [...(nets.get(group.id) ?? [])].map(([currency, people]) =>
      settlement(currency, people, me.id),
    ),
    entries,
    hasOlder,
  };
}

/** What the expense and payment forms need for every group you could add to. */
export async function readForms(db: Database, userId: string) {
  const mine = await db
    .select({ id: EvenGroup.id, name: EvenGroup.name, currency: EvenGroup.currency })
    .from(EvenMember)
    .innerJoin(EvenGroup, eq(EvenGroup.id, EvenMember.groupId))
    .where(and(eq(EvenMember.userId, userId), isNull(EvenMember.removedAt)))
    .orderBy(asc(EvenGroup.name));
  const ids = mine.map((group) => group.id);
  if (ids.length === 0) return [];
  const [members, last] = await Promise.all([
    db
      .select()
      .from(EvenMember)
      .where(inArray(EvenMember.groupId, ids))
      .orderBy(asc(EvenMember.position)),
    // On a trip, the next expense is most likely in the currency of the last one.
    db
      .selectDistinctOn([EvenEntry.groupId], {
        groupId: EvenEntry.groupId,
        currency: EvenEntry.currency,
      })
      .from(EvenEntry)
      .where(and(inArray(EvenEntry.groupId, ids), isNull(EvenEntry.deletedAt)))
      .orderBy(asc(EvenEntry.groupId), desc(EvenEntry.createdAt)),
  ]);
  const lastCurrency = new Map(last.map((entry) => [entry.groupId, entry.currency]));
  return mine.map((group) => ({
    id: group.id,
    name: group.name,
    currency: lastCurrency.get(group.id) ?? group.currency,
    people: members
      .filter((member) => member.groupId === group.id)
      .map((member) => person(member, userId)),
  }));
}

export async function readPeople(db: Database, me: Me) {
  const [[group], members] = await Promise.all([
    db.select().from(EvenGroup).where(eq(EvenGroup.id, me.groupId)),
    membersOf(db, me.groupId),
  ]);
  if (!group) throw new TRPCError({ code: "NOT_FOUND", message: "You cannot open this group." });
  return {
    name: group.name,
    inviteToken: group.inviteToken,
    isAdmin: me.isAdmin,
    people: members.map((member) => person(member, me.userId)),
  };
}

export async function readSettings(db: Database, me: Me) {
  const [[group], members, deleted] = await Promise.all([
    db.select().from(EvenGroup).where(eq(EvenGroup.id, me.groupId)),
    membersOf(db, me.groupId),
    listDeleted(db, me.groupId),
  ]);
  if (!group) throw new TRPCError({ code: "NOT_FOUND", message: "You cannot open this group." });
  return {
    name: group.name,
    currency: group.currency,
    isAdmin: me.isAdmin,
    canLeave: members.some((member) => member.userId !== null && member.id !== me.id),
    people: members.map((member) => person(member, me.userId)),
    deleted,
  };
}

export async function changeGroup(
  db: Database,
  groupId: string,
  input: { name: string; currency: string },
) {
  await db.update(EvenGroup).set(input).where(eq(EvenGroup.id, groupId));
}

/** The group's photos go with it: their rows with the group, their files after that. */
export async function deleteGroup(db: Database, store: PhotoStore | null, me: Me) {
  const photos = await db.transaction(async (tx) => {
    // The lock keeps new photos out of the group from here on.
    await lockAsAdmin(tx, me);
    const photos = await takePhotosOf(tx, [me.groupId]);
    await tx.delete(EvenGroup).where(eq(EvenGroup.id, me.groupId));
    return photos;
  });
  await dropFiles(store, photos);
}

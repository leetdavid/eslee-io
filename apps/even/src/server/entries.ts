import "server-only";

import { EvenChange, EvenComment, EvenEntry, EvenShare } from "@eslee/db/even";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNotNull, isNull } from "drizzle-orm";
import type { Category } from "@/lib/categories";
import type { FieldChange } from "@/lib/changes";
import type { EntryInput } from "@/lib/entry-input";
import { type Share, SplitError, sharesOf } from "@/lib/split";
import type { Database } from "@/server/database";
import { type Me, membersOf } from "@/server/members";
import type { PhotoStore } from "@/server/photo-store";
import { dropFiles, hasPhotos, photosOf, setPhotos } from "@/server/photos";

type EntryRow = typeof EvenEntry.$inferSelect;

const inGroup = (me: Me, entryId: string) =>
  and(eq(EvenEntry.id, entryId), eq(EvenEntry.groupId, me.groupId));

const notFound = () => new TRPCError({ code: "NOT_FOUND", message: "This expense is not here." });

const columns = (entry: EntryInput) => ({
  kind: entry.kind,
  title: entry.kind === "expense" ? entry.title : "",
  amount: entry.amount,
  currency: entry.currency,
  date: entry.date,
  category: entry.kind === "expense" ? entry.category : ("other" satisfies Category),
  note: entry.note,
  split: entry.kind === "expense" ? entry.split.mode : ("exact" as const),
});

/** The photos an entry is to have. Undefined, from a form that knows no photos, changes none. */
const photosFor = (entry: EntryInput) => (entry.kind === "expense" ? entry.photos : []);

/** The rows that say who paid and who owes, or the reason there are none. */
async function resolveShares(
  tx: Database,
  me: Me,
  entry: EntryInput,
  before: Share[],
): Promise<Share[]> {
  const members = await membersOf(tx, me.groupId);
  // Somebody who was taken out can still settle up, and stays in the expenses they were in.
  const already = new Set(before.map((share) => share.memberId));
  const everyone = members
    .filter((member) => entry.kind === "payment" || !member.removedAt || already.has(member.id))
    .map((member) => member.id);
  const { amount, currency } = entry;
  try {
    return entry.kind === "expense"
      ? sharesOf({ amount, currency, payers: entry.payers, split: entry.split, everyone })
      : sharesOf({
          amount,
          currency,
          payers: [{ id: entry.from, amount }],
          split: { mode: "exact", people: [{ id: entry.to, amount }] },
          everyone,
        });
  } catch (error) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message:
        error instanceof SplitError ? error.message : "Somebody in this expense left the group.",
    });
  }
}

/**
 * Adds an entry. Sending the same one again, after a lost answer, adds nothing. If it
 * was changed in between, the person has to know that the first one is what was saved.
 */
export async function addEntry(
  db: Database,
  store: PhotoStore | null,
  me: Me,
  id: string,
  entry: EntryInput,
) {
  await db.transaction(async (tx) => {
    const shares = await resolveShares(tx, me, entry, []);
    const added = await tx
      .insert(EvenEntry)
      .values({ id, groupId: me.groupId, ...columns(entry) })
      .onConflictDoNothing()
      .returning({ id: EvenEntry.id });
    if (added.length === 0) {
      const [same] = await tx.select().from(EvenEntry).where(inGroup(me, id));
      if (!same)
        throw new TRPCError({ code: "CONFLICT", message: "Open the form again and retry." });
      const saved = (await sharesIn(tx, [id])).get(id) ?? [];
      const wanted = { ...same, ...columns(entry) };
      if (
        same.kind !== wanted.kind ||
        differences(same, saved, wanted, shares).length > 0 ||
        (store && !(await hasPhotos(tx, id, photosFor(entry) ?? [])))
      )
        throw new TRPCError({
          code: "CONFLICT",
          message:
            "An earlier try already saved this, with other details. Go back to the group and change it there.",
        });
      return;
    }
    await tx.insert(EvenShare).values(shares.map((share) => ({ entryId: id, ...share })));
    await tx.insert(EvenChange).values({ entryId: id, memberId: me.id, action: "added" });
    if (store) await setPhotos(tx, me, id, photosFor(entry) ?? []);
  });
}

/** Saves an edit, unless somebody else saved one since `version` was read. */
export async function changeEntry(
  db: Database,
  store: PhotoStore | null,
  me: Me,
  id: string,
  version: number,
  entry: EntryInput,
) {
  const removed = await db.transaction(async (tx) => {
    const [before] = await tx.select().from(EvenEntry).where(inGroup(me, id)).for("update");
    if (!before || before.kind !== entry.kind) throw notFound();
    if (before.version !== version || before.deletedAt)
      throw new TRPCError({
        code: "CONFLICT",
        message:
          "Someone changed this while you were editing it. Open the new version, then make your change again.",
      });
    const sharesBefore = (await sharesIn(tx, [id])).get(id) ?? [];
    const shares = await resolveShares(tx, me, entry, sharesBefore);
    const after = { ...before, ...columns(entry) };
    const detail = differences(before, sharesBefore, after, shares);
    // Without a place to keep photos, the ones an expense has are left alone.
    const wanted = photosFor(entry);
    const photos = store && wanted ? await setPhotos(tx, me, id, wanted) : null;
    if (photos && photos.added + photos.removed.length > 0)
      detail.push({ field: "photos", added: photos.added, removed: photos.removed.length });
    if (detail.length === 0) return [];

    await tx
      .update(EvenEntry)
      .set({ ...columns(entry), version: version + 1 })
      .where(eq(EvenEntry.id, id));
    await tx.delete(EvenShare).where(eq(EvenShare.entryId, id));
    await tx.insert(EvenShare).values(shares.map((share) => ({ entryId: id, ...share })));
    await tx.insert(EvenChange).values({ entryId: id, memberId: me.id, action: "changed", detail });
    return photos?.removed ?? [];
  });
  await dropFiles(store, removed);
}

function differences(
  before: EntryRow,
  sharesBefore: Share[],
  after: EntryRow,
  sharesAfter: Share[],
): FieldChange[] {
  const changes: FieldChange[] = [];
  const money = ({ amount, currency }: EntryRow) => ({ amount, currency });
  const amountChanged = before.amount !== after.amount || before.currency !== after.currency;

  if (before.title !== after.title)
    changes.push({ field: "title", from: before.title, to: after.title });
  if (amountChanged) changes.push({ field: "amount", from: money(before), to: money(after) });
  if (before.date !== after.date)
    changes.push({ field: "date", from: before.date, to: after.date });
  if (before.category !== after.category)
    changes.push({
      field: "category",
      from: before.category as Category,
      to: after.category as Category,
    });
  if (before.note !== after.note) changes.push({ field: "note" });

  // A new amount moves every share, so then only different people or percentages count.
  const people = (shares: Share[], read: (share: Share) => number | null) =>
    shares
      .filter((share) => read(share) !== null)
      .map((share) => `${share.memberId}:${amountChanged ? "" : read(share)}`)
      .sort()
      .join();
  if (people(sharesBefore, ({ paid }) => paid) !== people(sharesAfter, ({ paid }) => paid))
    changes.push({ field: "payers" });
  const percents = (shares: Share[]) =>
    shares
      .map((share) => `${share.memberId}:${share.percent}`)
      .sort()
      .join();
  if (
    before.split !== after.split ||
    people(sharesBefore, ({ owed }) => owed) !== people(sharesAfter, ({ owed }) => owed) ||
    (after.split === "percent" && percents(sharesBefore) !== percents(sharesAfter))
  )
    changes.push({ field: "split" });
  return changes;
}

/** Deletes or restores an entry. It counts in no balance while it is deleted. */
export async function setDeleted(db: Database, me: Me, id: string, deleted: boolean) {
  await db.transaction(async (tx) => {
    const [entry] = await tx.select().from(EvenEntry).where(inGroup(me, id)).for("update");
    if (!entry) throw notFound();
    if (Boolean(entry.deletedAt) === deleted) return;
    await tx
      .update(EvenEntry)
      .set({ deletedAt: deleted ? new Date() : null, version: entry.version + 1 })
      .where(eq(EvenEntry.id, id));
    await tx
      .insert(EvenChange)
      .values({ entryId: id, memberId: me.id, action: deleted ? "deleted" : "restored" });
  });
}

export async function addComment(db: Database, me: Me, entryId: string, body: string) {
  const [entry] = await db.select({ id: EvenEntry.id }).from(EvenEntry).where(inGroup(me, entryId));
  if (!entry) throw notFound();
  await db.insert(EvenComment).values({ entryId, memberId: me.id, body });
}

async function sharesIn(db: Database, entryIds: string[]): Promise<Map<string, Share[]>> {
  const byEntry = new Map<string, Share[]>();
  if (entryIds.length === 0) return byEntry;
  const rows = await db.select().from(EvenShare).where(inArray(EvenShare.entryId, entryIds));
  for (const { entryId, ...share } of rows) {
    const shares = byEntry.get(entryId) ?? [];
    shares.push(share);
    byEntry.set(entryId, shares);
  }
  return byEntry;
}

/** The group's newest entries by date, and whether there are older ones. */
export async function listEntries(db: Database, groupId: string, count: number) {
  const rows = await db
    .select()
    .from(EvenEntry)
    .where(and(eq(EvenEntry.groupId, groupId), isNull(EvenEntry.deletedAt)))
    .orderBy(desc(EvenEntry.date), desc(EvenEntry.createdAt), desc(EvenEntry.id))
    .limit(count + 1);
  const shown = rows.slice(0, count);
  const shares = await sharesIn(
    db,
    shown.map((entry) => entry.id),
  );
  return {
    entries: shown.map((entry) => ({ ...view(entry), shares: shares.get(entry.id) ?? [] })),
    hasOlder: rows.length > count,
  };
}

const view = (entry: EntryRow) => ({
  id: entry.id,
  kind: entry.kind,
  title: entry.title,
  amount: entry.amount,
  currency: entry.currency,
  date: entry.date,
  category: entry.category as Category,
});

export async function readEntry(db: Database, store: PhotoStore | null, me: Me, id: string) {
  const [entry] = await db.select().from(EvenEntry).where(inGroup(me, id));
  if (!entry) throw notFound();
  const [shares, comments, changes, photos] = await Promise.all([
    sharesIn(db, [id]),
    db
      .select()
      .from(EvenComment)
      .where(eq(EvenComment.entryId, id))
      .orderBy(asc(EvenComment.createdAt)),
    db
      .select()
      .from(EvenChange)
      .where(eq(EvenChange.entryId, id))
      .orderBy(asc(EvenChange.createdAt)),
    store ? photosOf(db, id) : [],
  ]);
  return {
    ...view(entry),
    photos,
    note: entry.note,
    split: entry.split,
    version: entry.version,
    isDeleted: entry.deletedAt !== null,
    shares: shares.get(id) ?? [],
    activity: [
      ...comments.map(({ id, memberId, body, createdAt }) => ({
        kind: "comment" as const,
        id,
        memberId,
        body,
        at: createdAt,
      })),
      ...changes.map(({ id, memberId, action, detail, createdAt }) => ({
        kind: "change" as const,
        id,
        memberId,
        action,
        detail: (detail ?? []) as FieldChange[],
        at: createdAt,
      })),
    ].sort((a, b) => a.at.getTime() - b.at.getTime()),
  };
}

/** What was deleted from the group, newest first, with who did it. */
export async function listDeleted(db: Database, groupId: string) {
  const rows = await db
    .select()
    .from(EvenEntry)
    .where(and(eq(EvenEntry.groupId, groupId), isNotNull(EvenEntry.deletedAt)))
    .orderBy(desc(EvenEntry.deletedAt))
    .limit(50);
  const ids = rows.map((entry) => entry.id);
  const [shares, deletions] = await Promise.all([
    sharesIn(db, ids),
    ids.length === 0
      ? []
      : db
          .select()
          .from(EvenChange)
          .where(and(inArray(EvenChange.entryId, ids), eq(EvenChange.action, "deleted")))
          .orderBy(asc(EvenChange.createdAt)),
  ]);
  const deletedBy = new Map(deletions.map((change) => [change.entryId, change.memberId]));
  return rows.map((entry) => ({
    ...view(entry),
    shares: shares.get(entry.id) ?? [],
    deletedAt: entry.deletedAt as Date,
    deletedBy: deletedBy.get(entry.id) ?? null,
  }));
}

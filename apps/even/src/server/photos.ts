import "server-only";

import { randomUUID } from "node:crypto";
import { EvenMember, EvenPhoto } from "@eslee/db/even";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull, lt } from "drizzle-orm";
import { DID_NOT_UPLOAD, MAX_PHOTO_BYTES, MAX_TILE_BYTES } from "@/lib/photos";
import type { Database } from "@/server/database";
import type { Me } from "@/server/members";
import type { Bytes, PhotoStore } from "@/server/photo-store";

/** A photo whose expense is not saved after this long is taken away. */
const WAIT = 24 * 60 * 60 * 1000;
/** The most photos one person can have waiting for an expense in one group. */
const MAX_WAITING = 20;
/** The most of those old photos that one new photo takes away, so that it is not kept waiting. */
const MAX_SWEPT = 50;
/** How many files the bucket is asked to delete at the same time. */
const AT_ONCE = 20;

/** Why a file was not taken. The message is for the person who sent it. */
export class PhotoError extends Error {}

/** A photo is two files: itself under its id, and the small copy that a tile shows. */
export const fileOf = (id: string, size: "full" | "tile") => (size === "tile" ? `${id}-tile` : id);

const isJpeg = (bytes: Uint8Array) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;

/** Keeps a photo that somebody picked on the expense form. It waits there for the expense. */
export async function addPhoto(
  db: Database,
  store: PhotoStore,
  me: Me,
  photo: Bytes,
  tile: Bytes,
): Promise<string> {
  // The form only ever sends a JPEG it drew itself, so nothing else has a reason to arrive.
  if (!isJpeg(photo) || !isJpeg(tile)) throw new PhotoError("That file is not a photo.");
  if (photo.byteLength > MAX_PHOTO_BYTES || tile.byteLength > MAX_TILE_BYTES)
    throw new PhotoError("That photo is too big.");
  await sweep(db, store, me);
  const id = randomUUID();
  // The row comes first. If Even stops half way, the sweep finds the photo and its files.
  await db.insert(EvenPhoto).values({ id, groupId: me.groupId, memberId: me.id });
  try {
    // Both are waited for, so that a failure leaves no file still on its way.
    const puts = await Promise.allSettled([
      store.put(fileOf(id, "full"), photo),
      store.put(fileOf(id, "tile"), tile),
    ]);
    for (const put of puts) if (put.status === "rejected") throw put.reason;
    // The group can have gone meanwhile, and the row with it, before the files were there.
    const kept = await db.select({ id: EvenPhoto.id }).from(EvenPhoto).where(eq(EvenPhoto.id, id));
    if (kept.length === 0) throw new PhotoError(DID_NOT_UPLOAD);
  } catch (error) {
    await db.delete(EvenPhoto).where(eq(EvenPhoto.id, id));
    await dropFiles(store, [id]);
    throw error;
  }
  return id;
}

/**
 * Takes away photos that no expense was saved with: everybody's from a form left open or
 * closed a day ago, and all but this person's newest few. It runs when a photo is added,
 * so the photos of somebody who has left go with the next photo of anybody.
 */
async function sweep(db: Database, store: PhotoStore, me: Me) {
  const isWaiting = isNull(EvenPhoto.entryId);
  const old = db
    .select({ id: EvenPhoto.id })
    .from(EvenPhoto)
    .where(and(isWaiting, lt(EvenPhoto.createdAt, new Date(Date.now() - WAIT))))
    .orderBy(asc(EvenPhoto.createdAt))
    .limit(MAX_SWEPT);
  const tooMany = db
    .select({ id: EvenPhoto.id })
    .from(EvenPhoto)
    .where(and(isWaiting, eq(EvenPhoto.memberId, me.id)))
    .orderBy(desc(EvenPhoto.createdAt))
    .offset(MAX_WAITING - 1);
  const stale = [...(await old), ...(await tooMany)].map(({ id }) => id);
  if (stale.length === 0) return;
  // One of them can have been saved with an expense since, and then it stays.
  const gone = await db
    .delete(EvenPhoto)
    .where(and(inArray(EvenPhoto.id, stale), isWaiting))
    .returning({ id: EvenPhoto.id });
  await dropFiles(
    store,
    gone.map(({ id }) => id),
  );
}

/** True for somebody in the photo's group. Nobody else learns that the photo exists. */
export async function canSeePhoto(db: Database, userId: string, id: string): Promise<boolean> {
  const [photo] = await db
    .select({ id: EvenPhoto.id })
    .from(EvenPhoto)
    .innerJoin(
      EvenMember,
      // Who can open a group, as in `findMembership`.
      and(
        eq(EvenMember.groupId, EvenPhoto.groupId),
        eq(EvenMember.userId, userId),
        isNull(EvenMember.removedAt),
      ),
    )
    .where(eq(EvenPhoto.id, id));
  return photo !== undefined;
}

/** The photos of an expense, in the order they were added. */
export const photosOf = (db: Database, entryId: string) =>
  db
    .select({ id: EvenPhoto.id, memberId: EvenPhoto.memberId, at: EvenPhoto.createdAt })
    .from(EvenPhoto)
    .where(eq(EvenPhoto.entryId, entryId))
    .orderBy(asc(EvenPhoto.createdAt), asc(EvenPhoto.id));

/** What saving this list would do to the photos of an expense. */
async function compare(tx: Database, entryId: string, wanted: string[]) {
  const now = (await photosOf(tx, entryId)).map(({ id }) => id);
  return {
    fresh: [...new Set(wanted)].filter((id) => !now.includes(id)),
    removed: now.filter((id) => !wanted.includes(id)),
  };
}

export async function hasPhotos(tx: Database, entryId: string, wanted: string[]) {
  const { fresh, removed } = await compare(tx, entryId, wanted);
  return fresh.length === 0 && removed.length === 0;
}

/**
 * Makes `wanted` the photos of an expense. The rows of removed photos go here; their files
 * go with `dropFiles`, once the change is saved for good.
 */
export async function setPhotos(tx: Database, me: Me, entryId: string, wanted: string[]) {
  const { fresh, removed } = await compare(tx, entryId, wanted);
  if (fresh.length > 0) {
    // Only what this account added itself, on a form. The form may have been for another group.
    const mine = tx
      .select({ id: EvenMember.id })
      .from(EvenMember)
      .where(eq(EvenMember.userId, me.userId));
    const saved = await tx
      .update(EvenPhoto)
      .set({ entryId, groupId: me.groupId, memberId: me.id })
      .where(
        and(
          inArray(EvenPhoto.id, fresh),
          isNull(EvenPhoto.entryId),
          inArray(EvenPhoto.memberId, mine),
        ),
      )
      .returning({ id: EvenPhoto.id });
    if (saved.length !== fresh.length)
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "A photo is no longer here. Take it off and add it again.",
      });
  }
  if (removed.length > 0) await tx.delete(EvenPhoto).where(inArray(EvenPhoto.id, removed));
  return { added: fresh.length, removed };
}

/**
 * Deletes the rows of every photo in groups that are about to be deleted, and returns
 * their ids for `dropFiles`. Only a row deleted here loses its files: a photo that moved
 * to another group a moment ago is not among them.
 */
export async function takePhotosOf(tx: Database, groupIds: string[]): Promise<string[]> {
  if (groupIds.length === 0) return [];
  const photos = await tx
    .delete(EvenPhoto)
    .where(inArray(EvenPhoto.groupId, groupIds))
    .returning({ id: EvenPhoto.id });
  return photos.map(({ id }) => id);
}

/**
 * Deletes the files of photos whose rows are gone. If that fails, the change itself is
 * already saved and nobody can reach the files, so their names are only written down.
 */
export async function dropFiles(store: PhotoStore | null, ids: string[]) {
  if (!store) return;
  const names = ids.flatMap((id) => [fileOf(id, "full"), fileOf(id, "tile")]);
  const failed: string[] = [];
  for (let from = 0; from < names.length; from += AT_ONCE) {
    const batch = names.slice(from, from + AT_ONCE);
    const results = await Promise.allSettled(batch.map((name) => store.delete(name)));
    const lost = batch.filter((_, index) => results[index]?.status === "rejected");
    failed.push(...lost);
    // A bucket that deleted none of these will not delete the rest, and somebody is waiting.
    if (lost.length === batch.length) {
      failed.push(...names.slice(from + AT_ONCE));
      break;
    }
  }
  // As one line of text: the log cuts a list short, and it is the only record of these names.
  if (failed.length > 0)
    console.error("Even could not delete these files of photos", failed.join(" "));
}

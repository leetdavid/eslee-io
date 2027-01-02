import "server-only";

import { randomUUID } from "node:crypto";
import { EvenMember, EvenPhoto } from "@eslee/db/even";
import { TRPCError } from "@trpc/server";
import { and, asc, desc, eq, inArray, isNull } from "drizzle-orm";
import { MAX_PHOTO_BYTES, MAX_TILE_BYTES } from "@/lib/photos";
import type { Database } from "@/server/database";
import type { Me } from "@/server/members";
import type { Bytes, PhotoStore } from "@/server/photo-store";

/** A photo whose expense is not saved after this long is taken away. */
const WAIT = 24 * 60 * 60 * 1000;
/** The most photos one person can have waiting for an expense in one group. */
const MAX_WAITING = 20;

/** Why a file was not taken. The message is for the person who sent it. */
export class PhotoError extends Error {}

/** A photo is two files: itself under its id, and the small copy that a tile shows. */
const tileOf = (id: string) => `${id}-tile`;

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
  await Promise.all([store.put(id, photo), store.put(tileOf(id), tile)]);
  try {
    await db
      .insert(EvenPhoto)
      .values({ id, groupId: me.groupId, memberId: me.id, bytes: photo.byteLength });
  } catch (error) {
    await dropFiles(store, [id]);
    throw error;
  }
  return id;
}

/**
 * Takes away this person's photos that no expense was saved with: the ones from a form
 * left open or closed a day ago, and all but the newest few.
 */
async function sweep(db: Database, store: PhotoStore, me: Me) {
  const waiting = await db
    .select({ id: EvenPhoto.id, createdAt: EvenPhoto.createdAt })
    .from(EvenPhoto)
    .where(and(eq(EvenPhoto.memberId, me.id), isNull(EvenPhoto.entryId)))
    .orderBy(desc(EvenPhoto.createdAt));
  const old = Date.now() - WAIT;
  const stale = waiting
    .filter(({ createdAt }, index) => index >= MAX_WAITING - 1 || createdAt.getTime() < old)
    .map(({ id }) => id);
  if (stale.length === 0) return;
  // One of them can have been saved with an expense since, and then it stays.
  const gone = await db
    .delete(EvenPhoto)
    .where(and(inArray(EvenPhoto.id, stale), isNull(EvenPhoto.entryId)))
    .returning({ id: EvenPhoto.id });
  await dropFiles(
    store,
    gone.map(({ id }) => id),
  );
}

/** The file, for somebody in the photo's group. Anybody else gets what a missing photo gets. */
export async function readPhoto(
  db: Database,
  store: PhotoStore,
  userId: string,
  id: string,
  size: "full" | "tile",
): Promise<BodyInit | null> {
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
  return photo ? store.get(size === "tile" ? tileOf(id) : id) : null;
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

/** Every photo in these groups, for when the groups are deleted. */
export async function photosIn(tx: Database, groupIds: string[]): Promise<string[]> {
  if (groupIds.length === 0) return [];
  const photos = await tx
    .select({ id: EvenPhoto.id })
    .from(EvenPhoto)
    .where(inArray(EvenPhoto.groupId, groupIds));
  return photos.map(({ id }) => id);
}

/**
 * Deletes the files of photos whose rows are gone. If that fails, the change itself is
 * already saved and nobody can reach the files, so it is only written down.
 */
export async function dropFiles(store: PhotoStore | null, ids: string[]) {
  if (!store || ids.length === 0) return;
  try {
    await store.delete(ids.flatMap((id) => [id, tileOf(id)]));
  } catch (error) {
    console.error("Even could not delete the files of these photos", ids, error);
  }
}

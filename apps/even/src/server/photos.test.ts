import { EvenPhoto } from "@eslee/db/even";
import { eq, inArray } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { changeText } from "@/lib/changes-text";
import { MAX_PHOTO_BYTES } from "@/lib/photos";
import { findMembership } from "@/server/members";
import type { PhotoStore } from "@/server/photo-store";
import { addPhoto, canSeePhoto, dropFiles, fileOf } from "@/server/photos";
import { createCaller } from "@/server/router";
import { type Account, expense, makeGroup, newId, openWorld, type World } from "../../test/world";

let world: World;
let ann: Account;

beforeAll(async () => {
  world = await openWorld();
  ann = await world.account("Ann");
});

/** Bytes that start the way a JPEG does. */
function jpeg(size = 16) {
  const bytes = new Uint8Array(size);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
}

/** Picks a photo on the expense form of a group, as this account. */
async function pick(account: Account, groupId: string, store: PhotoStore = world.store) {
  const me = await findMembership(world.db, groupId, account.id);
  if (!me) throw new Error(`${account.name} is not in the group`);
  return addPhoto(world.db, store, me, jpeg(), jpeg());
}

/** Makes photos as old as ones that waited more than a day. */
const age = (ids: string[]) =>
  world.db
    .update(EvenPhoto)
    .set({ createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000) })
    .where(inArray(EvenPhoto.id, ids));
const rowsOf = (ids: string[]) =>
  world.db.select().from(EvenPhoto).where(inArray(EvenPhoto.id, ids));

/** A group of Ann and Ben, who has joined, and a dinner that takes photos. */
async function trip() {
  const group = await makeGroup(ann, ["Ben"]);
  const ben = await world.account("Ben");
  await ben.api.invite.accept({ token: group.inviteToken, memberId: group.idOf("Ben") });
  const dinner = (photos: string[]) =>
    expense({
      amount: 1000,
      payers: [{ id: group.idOf("Ann"), amount: 1000 }],
      split: { mode: "equal", people: [group.idOf("Ann"), group.idOf("Ben")] },
      photos,
    });
  return { ...group, ben, dinner };
}

/** What the address of a photo gives this account: the file, or nothing outside its group. */
const read = async (account: Account, id: string, size: "full" | "tile" = "full") =>
  ((await canSeePhoto(world.db, account.id, id)) && world.store.files.get(fileOf(id, size))) ||
  null;
const filesOf = (id: string) => [world.store.files.has(id), world.store.files.has(`${id}-tile`)];

describe("photos", () => {
  it("keeps the photos of an expense, in the order they were added", async () => {
    const { groupId, idOf, ben, dinner } = await trip();
    const photos = [await pick(ann, groupId), await pick(ann, groupId)];
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner(photos) });
    const entry = await ben.api.entry.read({ groupId, entryId });
    expect(entry.photos.map(({ id }) => id)).toEqual(photos);
    expect(entry.photos[0]?.memberId).toBe(idOf("Ann"));
    expect(await read(ben, photos[0] as string)).toEqual(jpeg());
    expect(await read(ben, photos[0] as string, "tile")).not.toBeNull();
  });

  it("takes five photos and refuses a sixth", async () => {
    const { groupId, dinner } = await trip();
    const photos = await Promise.all([1, 2, 3, 4, 5, 6].map(() => pick(ann, groupId)));
    await expect(
      ann.api.entry.add({ groupId, entryId: newId(), entry: dinner(photos) }),
    ).rejects.toThrow("An expense can have 5 photos at most.");
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner(photos.slice(0, 5)) });
    expect((await ann.api.entry.read({ groupId, entryId })).photos).toHaveLength(5);
  });

  it("refuses photos on a payment", async () => {
    const { groupId, idOf } = await trip();
    const payment = {
      kind: "payment" as const,
      amount: 500,
      currency: "HKD",
      date: "2026-12-14",
      note: "",
      from: idOf("Ben"),
      to: idOf("Ann"),
    };
    const photo = await pick(ann, groupId);
    await expect(
      ann.api.entry.add({ groupId, entryId: newId(), entry: { ...payment, photos: [photo] } }),
    ).rejects.toThrow("A payment has no photos.");
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: payment });
    expect((await ann.api.entry.read({ groupId, entryId })).photos).toEqual([]);
  });

  it("records who added and who removed a photo, and deletes a removed photo's files", async () => {
    const { groupId, idOf, ben, dinner } = await trip();
    const [first, second] = [await pick(ann, groupId), await pick(ann, groupId)];
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([first, second]) });

    // Ben takes Ann's first photo off and puts one of his own on.
    const third = await pick(ben, groupId);
    await ben.api.entry.change({ groupId, entryId, version: 1, entry: dinner([second, third]) });
    const entry = await ann.api.entry.read({ groupId, entryId });
    expect(entry.version).toBe(2);
    expect(entry.photos.map(({ id, memberId }) => [id, memberId])).toEqual([
      [second, idOf("Ann")],
      [third, idOf("Ben")],
    ]);
    const change = entry.activity.at(-1);
    expect(change).toMatchObject({ kind: "change", action: "changed", memberId: idOf("Ben") });
    expect(change?.kind === "change" && change.detail).toEqual([
      { field: "photos", added: 1, removed: 1 },
    ]);
    expect(filesOf(first)).toEqual([false, false]);
    expect(filesOf(second)).toEqual([true, true]);
    expect(await read(ann, first)).toBeNull();

    // The same photos again change nothing.
    await ann.api.entry.change({ groupId, entryId, version: 2, entry: dinner([third, second]) });
    expect((await ann.api.entry.read({ groupId, entryId })).version).toBe(2);
  });

  it("says in words what happened to the photos", () => {
    expect(changeText([{ field: "photos", added: 1, removed: 0 }])).toBe("added a photo");
    expect(changeText([{ field: "photos", added: 0, removed: 2 }])).toBe("removed 2 photos");
    expect(changeText([{ field: "note" }, { field: "photos", added: 2, removed: 1 }])).toBe(
      "changed the note, added 2 photos and removed a photo",
    );
  });

  it("shows a photo to nobody outside its group", async () => {
    const { groupId, ben, dinner } = await trip();
    const photo = await pick(ann, groupId);
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([photo]) });
    const eve = await world.account("Eve");
    expect(await read(eve, photo)).toBeNull();
    expect(await read(ben, photo)).not.toBeNull();
    // Somebody who was taken out of the group is outside it.
    const { people } = await ann.api.people.list({ groupId });
    const benId = people.find((person) => person.name === "Ben")?.id as string;
    await ann.api.people.remove({ groupId, memberId: benId });
    expect(await read(ben, photo)).toBeNull();
  });

  it("puts on an expense only what the same account picked, once", async () => {
    const { groupId, ben, dinner } = await trip();
    const anns = await pick(ann, groupId);
    // Ben cannot save Ann's waiting photo with his expense, even if he learns its id.
    await expect(
      ben.api.entry.add({ groupId, entryId: newId(), entry: dinner([anns]) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await ann.api.entry.add({ groupId, entryId: newId(), entry: dinner([anns]) });
    // A photo is on one expense at most.
    await expect(
      ann.api.entry.add({ groupId, entryId: newId(), entry: dinner([anns]) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      ann.api.entry.add({ groupId, entryId: newId(), entry: dinner([newId()]) }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // A refused expense is not saved at all.
    expect((await ann.api.group.read({ groupId, count: 30 })).entries).toHaveLength(1);
  });

  it("moves a photo with the form to another of your groups", async () => {
    const first = await trip();
    const second = await makeGroup(ann, ["Cat"]);
    const photo = await pick(ann, first.groupId);
    const entryId = newId();
    await ann.api.entry.add({
      groupId: second.groupId,
      entryId,
      entry: expense({
        amount: 1000,
        payers: [{ id: second.idOf("Ann"), amount: 1000 }],
        split: { mode: "equal", people: [second.idOf("Cat")] },
        photos: [photo],
      }),
    });
    const entry = await ann.api.entry.read({ groupId: second.groupId, entryId });
    expect(entry.photos).toMatchObject([{ id: photo, memberId: second.idOf("Ann") }]);
    // Ben is in the first group only.
    expect(await read(first.ben, photo)).toBeNull();

    // The group it was picked in goes, with the photos that are still its own.
    const stayed = await pick(ann, first.groupId);
    await ann.api.group.delete({ groupId: first.groupId });
    expect(filesOf(stayed)).toEqual([false, false]);
    expect(filesOf(photo)).toEqual([true, true]);
    expect(await read(ann, photo)).toEqual(jpeg());
  });

  it("adds the photos once, however often the form is sent", async () => {
    const { groupId, dinner } = await trip();
    const [first, second] = [await pick(ann, groupId), await pick(ann, groupId)];
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([first]) });
    await ann.api.entry.add({ groupId, entryId, entry: dinner([first]) });
    await expect(
      ann.api.entry.add({ groupId, entryId, entry: dinner([first, second]) }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await ann.api.entry.read({ groupId, entryId })).photos).toHaveLength(1);
  });

  it("takes away photos that waited a day for their expense, and all but the newest few", async () => {
    const { groupId, ben, dinner } = await trip();
    const [old, kept, saved] = [
      await pick(ann, groupId),
      await pick(ann, groupId),
      await pick(ann, groupId),
    ];
    await ann.api.entry.add({ groupId, entryId: newId(), entry: dinner([saved]) });
    const [bensOld, bens] = [await pick(ben, groupId), await pick(ben, groupId)];
    await age([old, saved, bensOld]);

    await pick(ann, groupId);
    // Whoever picked it: Ben may never add a photo again.
    for (const id of [old, bensOld]) expect(filesOf(id)).toEqual([false, false]);
    expect(await rowsOf([old, bensOld])).toEqual([]);
    // One that is on an expense stays, and so do the new ones.
    for (const id of [kept, saved, bens]) expect(filesOf(id)).toEqual([true, true]);

    for (let count = 0; count < 20; count++) await pick(ann, groupId);
    const waiting = await world.db.select().from(EvenPhoto).where(eq(EvenPhoto.groupId, groupId));
    expect(waiting.filter((photo) => !photo.entryId && photo.id !== bens)).toHaveLength(20);
    expect(filesOf(kept)).toEqual([false, false]);
    expect(filesOf(bens)).toEqual([true, true]);
  });

  it("takes away the waiting photos of people who have left, 50 with each new photo", async () => {
    const { groupId, idOf, ben } = await trip();
    const eve = await world.account("Eve");
    const alone = await makeGroup(eve);
    const [bens, eves] = [await pick(ben, groupId), await pick(eve, alone.groupId)];
    await ben.api.group.leave({ groupId });
    await eve.api.account.delete();
    // Eve's group went with her account, and its photo with the group.
    expect(filesOf(eves)).toEqual([false, false]);
    expect(filesOf(bens)).toEqual([true, true]);

    // Ben never adds a photo again, and more than one run's worth waits with his.
    const more = Array.from({ length: 54 }, () => newId());
    await world.db
      .insert(EvenPhoto)
      .values(more.map((id) => ({ id, groupId, memberId: idOf("Ben") })));
    await age([bens, ...more]);
    await pick(ann, groupId);
    expect(await rowsOf([bens, ...more])).toHaveLength(5);
    await pick(ann, groupId);
    expect(await rowsOf([bens, ...more])).toEqual([]);
    expect(filesOf(bens)).toEqual([false, false]);
  });

  it("leaves no file behind when one of a photo's two files does not arrive", async () => {
    const { groupId } = await trip();
    const failing: PhotoStore = {
      ...world.store,
      async put(name, bytes) {
        if (name.endsWith("-tile")) throw new Error("The bucket is down");
        // The photo itself arrives after its small copy has failed.
        await new Promise((resolve) => setTimeout(resolve, 20));
        await world.store.put(name, bytes);
      },
    };
    const before = {
      files: world.store.files.size,
      rows: (await world.db.select().from(EvenPhoto)).length,
    };
    await expect(pick(ann, groupId, failing)).rejects.toThrow("The bucket is down");
    expect(world.store.files.size).toBe(before.files);
    expect(await world.db.select().from(EvenPhoto)).toHaveLength(before.rows);
  });

  it("has the row of a photo before its files, and no photo of a group that went meanwhile", async () => {
    const { groupId } = await trip();
    const rows: number[] = [];
    const watching: PhotoStore = {
      ...world.store,
      async put(name, bytes) {
        rows.push((await rowsOf([name.replace("-tile", "")])).length);
        await world.store.put(name, bytes);
      },
    };
    const photo = await pick(ann, groupId, watching);
    expect(rows).toEqual([1, 1]);
    expect(filesOf(photo)).toEqual([true, true]);

    // Ann deletes the group while a photo of hers is on its way to the bucket.
    const before = world.store.files.size - 2;
    const slow: PhotoStore = {
      ...world.store,
      async put(name, bytes) {
        if (!name.endsWith("-tile")) await ann.api.group.delete({ groupId });
        await world.store.put(name, bytes);
      },
    };
    await expect(pick(ann, groupId, slow)).rejects.toThrow(
      "That photo did not upload. Try again or remove it.",
    );
    expect(world.store.files.size).toBe(before);
    expect(await world.db.select().from(EvenPhoto).where(eq(EvenPhoto.groupId, groupId))).toEqual(
      [],
    );
  });

  it("deletes files 20 at a time, and goes on past one that fails", async () => {
    const files = new Set(
      Array.from({ length: 45 }, () => newId()).flatMap((id) => [id, `${id}-tile`]),
    );
    const ids = [...files].filter((name) => !name.endsWith("-tile"));
    const stuck = `${ids[7]}-tile`;
    let now = 0;
    let most = 0;
    const store: PhotoStore = {
      ...world.store,
      async delete(name) {
        most = Math.max(most, ++now);
        await new Promise((resolve) => setTimeout(resolve, 2));
        now--;
        if (name === stuck) throw new Error("The bucket is down");
        files.delete(name);
      },
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await dropFiles(store, ids);
    expect(most).toBe(20);
    expect([...files]).toEqual([stuck]);
    expect(log).toHaveBeenCalledWith("Even could not delete these files of photos", stuck);
    log.mockRestore();
  });

  it("stops asking a bucket that deletes nothing", async () => {
    const ids = Array.from({ length: 45 }, () => newId());
    let asked = 0;
    const down: PhotoStore = {
      ...world.store,
      async delete() {
        asked++;
        throw new Error("The bucket is down");
      },
    };
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await dropFiles(down, ids);
    expect(asked).toBe(20);
    expect(log).toHaveBeenCalledWith(
      "Even could not delete these files of photos",
      ids.flatMap((id) => [id, `${id}-tile`]).join(" "),
    );
    log.mockRestore();
  });

  it("refuses a file that is not a JPEG, and one that is too big", async () => {
    const { groupId } = await trip();
    const me = await findMembership(world.db, groupId, ann.id);
    if (!me) throw new Error("Ann is not in the group");
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const page = new TextEncoder().encode("<script>alert(1)</script>") as Uint8Array<ArrayBuffer>;
    const before = world.store.files.size;
    for (const [photo, tile] of [
      [png, jpeg()],
      [jpeg(), png],
      [page, jpeg()],
      [new Uint8Array(0), jpeg()],
    ] as const)
      await expect(addPhoto(world.db, world.store, me, photo, tile)).rejects.toThrow(
        "That file is not a photo.",
      );
    for (const [photo, tile] of [
      [jpeg(MAX_PHOTO_BYTES + 1), jpeg()],
      [jpeg(), jpeg(200_001)],
    ] as const)
      await expect(addPhoto(world.db, world.store, me, photo, tile)).rejects.toThrow(
        "That photo is too big.",
      );
    expect(world.store.files.size).toBe(before);
    await addPhoto(world.db, world.store, me, jpeg(MAX_PHOTO_BYTES), jpeg(200_000));
  });

  it("keeps the photos of a deleted expense, and deletes them with the group", async () => {
    const { groupId, dinner } = await trip();
    const photos = [await pick(ann, groupId), await pick(ann, groupId)];
    const waiting = await pick(ann, groupId);
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner(photos) });
    await ann.api.entry.delete({ groupId, entryId });
    expect((await ann.api.entry.read({ groupId, entryId })).photos).toHaveLength(2);
    expect(await read(ann, photos[0] as string)).not.toBeNull();

    await ann.api.group.delete({ groupId });
    for (const id of [...photos, waiting]) expect(filesOf(id)).toEqual([false, false]);
    expect(await world.db.select().from(EvenPhoto).where(eq(EvenPhoto.groupId, groupId))).toEqual(
      [],
    );
  });

  it("deletes the photos of a group that goes with its last account", async () => {
    const cat = await world.account("Cat");
    const alone = await makeGroup(cat, ["Dan"]);
    const shared = await makeGroup(cat, ["Ann"]);
    await ann.api.invite.accept({ token: shared.inviteToken, memberId: shared.idOf("Ann") });
    const add = async (group: typeof alone) => {
      const photo = await pick(cat, group.groupId);
      await cat.api.entry.add({
        groupId: group.groupId,
        entryId: newId(),
        entry: expense({
          amount: 1000,
          payers: [{ id: group.idOf("Cat"), amount: 1000 }],
          split: { mode: "equal", people: [group.idOf("Cat")] },
          photos: [photo],
        }),
      });
      return photo;
    };
    const [gone, stays] = [await add(alone), await add(shared)];
    await cat.api.account.delete();
    expect(filesOf(gone)).toEqual([false, false]);
    // The other group is still Ann's, with everything in it.
    expect(await read(ann, stays)).not.toBeNull();
  });

  it("takes a form that sends no photos: none on a new expense, the same ones on an edit", async () => {
    const { groupId, dinner } = await trip();
    // A form that was open before Even had photos.
    const { photos: _, ...old } = dinner([]) as ReturnType<typeof dinner> & { photos: string[] };
    const fresh = newId();
    await ann.api.entry.add({ groupId, entryId: fresh, entry: old });
    expect((await ann.api.entry.read({ groupId, entryId: fresh })).photos).toEqual([]);

    const photo = await pick(ann, groupId);
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([photo]) });
    await ann.api.entry.change({ groupId, entryId, version: 1, entry: { ...old, note: "Late" } });
    const entry = await ann.api.entry.read({ groupId, entryId });
    expect([entry.version, entry.note]).toEqual([2, "Late"]);
    expect(entry.photos.map(({ id }) => id)).toEqual([photo]);
    const change = entry.activity.at(-1);
    expect(change?.kind === "change" && change.detail).toEqual([{ field: "note" }]);
    expect(filesOf(photo)).toEqual([true, true]);
  });

  it("changes no photo when somebody else saved the expense first", async () => {
    const { groupId, ben, dinner } = await trip();
    const [first, second] = [await pick(ann, groupId), await pick(ann, groupId)];
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([first, second]) });
    // Both open the form. Ben saves first.
    const bens = await pick(ben, groupId);
    await ben.api.entry.change({ groupId, entryId, version: 1, entry: dinner([first, bens]) });
    const anns = await pick(ann, groupId);
    await expect(
      ann.api.entry.change({ groupId, entryId, version: 1, entry: dinner([second, anns]) }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    const entry = await ann.api.entry.read({ groupId, entryId });
    expect(entry.photos.map(({ id }) => id)).toEqual([first, bens]);
    // Ann's new photo still waits for her, so her next try can save it.
    expect(await rowsOf([anns])).toMatchObject([{ entryId: null }]);
    for (const id of [first, bens, anns]) expect(filesOf(id)).toEqual([true, true]);
    await ann.api.entry.change({
      groupId,
      entryId,
      version: 2,
      entry: dinner([first, bens, anns]),
    });
    expect((await ann.api.entry.read({ groupId, entryId })).photos).toHaveLength(3);
  });

  it("gives a restored expense its photos back", async () => {
    const { groupId, ben, dinner } = await trip();
    const photo = await pick(ann, groupId);
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([photo]) });
    await ann.api.entry.delete({ groupId, entryId });
    await ben.api.entry.restore({ groupId, entryId });
    const entry = await ann.api.entry.read({ groupId, entryId });
    expect([entry.isDeleted, entry.photos.map(({ id }) => id)]).toEqual([false, [photo]]);
    expect(await read(ben, photo)).toEqual(jpeg());
  });

  it("leaves photos alone where there is no place to keep them", async () => {
    const { groupId, dinner } = await trip();
    const photo = await pick(ann, groupId);
    const entryId = newId();
    await ann.api.entry.add({ groupId, entryId, entry: dinner([photo]) });
    const without = createCaller({
      db: world.db,
      user: { id: ann.id, name: "Ann", email: "" },
      store: null,
    });
    expect((await without.entry.read({ groupId, entryId })).photos).toEqual([]);
    await without.entry.change({ groupId, entryId, version: 1, entry: dinner([]) });
    const entry = await ann.api.entry.read({ groupId, entryId });
    expect([entry.version, entry.photos.length]).toEqual([1, 1]);
  });
});

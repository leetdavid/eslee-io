import { EvenPhoto } from "@eslee/db/even";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { changeText } from "@/lib/changes-text";
import { MAX_PHOTO_BYTES } from "@/lib/photos";
import { findMembership } from "@/server/members";
import { addPhoto, readPhoto } from "@/server/photos";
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
async function pick(account: Account, groupId: string) {
  const me = await findMembership(world.db, groupId, account.id);
  if (!me) throw new Error(`${account.name} is not in the group`);
  return addPhoto(world.db, world.store, me, jpeg(), jpeg());
}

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

const read = (account: Account, id: string) =>
  readPhoto(world.db, world.store, account.id, id, "full");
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
    expect(
      await readPhoto(world.db, world.store, ben.id, photos[0] as string, "tile"),
    ).not.toBeNull();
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
    const bens = await pick(ben, groupId);
    const longAgo = new Date(Date.now() - 25 * 60 * 60 * 1000);
    for (const id of [old, saved, bens])
      await world.db.update(EvenPhoto).set({ createdAt: longAgo }).where(eq(EvenPhoto.id, id));

    await pick(ann, groupId);
    expect(filesOf(old)).toEqual([false, false]);
    expect(await world.db.select().from(EvenPhoto).where(eq(EvenPhoto.id, old))).toEqual([]);
    // One that is on an expense stays, and so do a new one and somebody else's.
    for (const id of [kept, saved, bens]) expect(filesOf(id)).toEqual([true, true]);

    for (let count = 0; count < 20; count++) await pick(ann, groupId);
    const waiting = await world.db.select().from(EvenPhoto).where(eq(EvenPhoto.groupId, groupId));
    expect(waiting.filter((photo) => !photo.entryId && photo.id !== bens)).toHaveLength(20);
    expect(filesOf(kept)).toEqual([false, false]);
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

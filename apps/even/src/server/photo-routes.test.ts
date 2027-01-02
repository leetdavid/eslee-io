import { EvenPhoto } from "@eslee/db/even";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/photos/[photoId]/route";
import { POST } from "@/app/api/photos/route";
import { MAX_PHOTO_BYTES } from "@/lib/photos";
import type { PhotoStore } from "@/server/photo-store";
import type { SessionUser } from "@/server/session";
import { type Account, expense, makeGroup, newId, openWorld, type World } from "../../test/world";

// The two addresses a browser talks to, with the session and the database of a test.
let world: World;
const sessions = new Map<string, SessionUser>();
vi.mock("@/server/session", () => ({
  userFrom: async (headers: Headers) => sessions.get(headers.get("cookie") ?? "") ?? null,
}));
vi.mock("@/server/database", async (original) => ({
  ...(await original<typeof import("@/server/database")>()),
  getDatabase: async () => world.db,
}));

const HERE = "http://localhost:3013";
const kept = globalThis as typeof globalThis & { evenPhotos?: PhotoStore | null };

let ann: Account;
let ben: Account;
let groupId: string;

/** Signs an account in: its name is its cookie. */
async function signIn(name: string) {
  const account = await world.account(name);
  sessions.set(name, { id: account.id, name, email: "" });
  return account;
}

beforeAll(async () => {
  world = await openWorld();
  kept.evenPhotos = world.store;
  [ann, ben] = [await signIn("Ann"), await signIn("Ben")];
  // Eve has an account and is in no group.
  await signIn("Eve");
  const group = await makeGroup(ann, ["Ben"]);
  await ben.api.invite.accept({ token: group.inviteToken, memberId: group.idOf("Ben") });
  groupId = group.groupId;
});

function jpeg(size = 16, fill = 0) {
  const bytes = new Uint8Array(size).fill(fill);
  bytes.set([0xff, 0xd8, 0xff]);
  return bytes;
}

type Bytes = Uint8Array<ArrayBuffer>;
type Sent = {
  photo?: Bytes | null;
  tile?: Bytes;
  headers?: Record<string, string>;
  length?: null;
};

function send(cookie: string | null, over: Sent = {}) {
  const form = new FormData();
  form.set("groupId", groupId);
  if (over.photo !== null) form.set("photo", new Blob([over.photo ?? jpeg(16, 1)]));
  form.set("tile", new Blob([over.tile ?? jpeg(16, 2)]));
  const headers = new Headers({
    host: "localhost:3013",
    origin: HERE,
    cookie: cookie ?? "",
    // A browser says how long its request is. A request made here does not.
    "content-length": "1000",
    ...over.headers,
  });
  if (over.length === null) headers.delete("content-length");
  return POST(new Request(`${HERE}/api/photos`, { method: "POST", body: form, headers }));
}

function open(cookie: string | null, id: string, over: { tile?: boolean; etag?: string } = {}) {
  const headers = { cookie: cookie ?? "", ...(over.etag ? { "if-none-match": over.etag } : {}) };
  const request = new Request(`${HERE}/api/photos/${id}${over.tile ? "?size=tile" : ""}`, {
    headers,
  });
  return GET(request, { params: Promise.resolve({ photoId: id }) });
}

const bytesOf = async (response: Response) => new Uint8Array(await response.arrayBuffer());
const messageOf = async (response: Response) =>
  ((await response.json()) as { message: string }).message;

describe("the address that takes a photo", () => {
  it("keeps the two files of somebody in the group, to wait for the expense", async () => {
    const response = await send("Ann");
    expect(response.status).toBe(200);
    const { id } = (await response.json()) as { id: string };
    expect(world.store.files.get(id)).toEqual(jpeg(16, 1));
    expect(world.store.files.get(`${id}-tile`)).toEqual(jpeg(16, 2));
    expect(await world.db.select().from(EvenPhoto).where(eq(EvenPhoto.id, id))).toMatchObject([
      { groupId, entryId: null },
    ]);
  });

  it("takes nothing from anybody else, or from another site", async () => {
    const before = world.store.files.size;
    const signedOut = await send(null);
    expect([signedOut.status, await messageOf(signedOut)]).toEqual([401, "Sign in first."]);
    const outsider = await send("Eve");
    expect([outsider.status, await messageOf(outsider)]).toEqual([
      404,
      "You cannot open this group.",
    ]);
    // Ann's browser, made to send by a page of another site.
    for (const origin of ["https://evil.example", "null"])
      expect((await send("Ann", { headers: { origin } })).status).toBe(403);
    expect(world.store.files.size).toBe(before);
  });

  it("takes only a photo, and only a small enough one", async () => {
    const before = world.store.files.size;
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const sent of [{ photo: png }, { tile: png }, { photo: null }]) {
      const response = await send("Ann", sent);
      expect([response.status, await messageOf(response)]).toEqual([
        400,
        "That file is not a photo.",
      ]);
    }
    const long = await send("Ann", { headers: { "content-length": "5000000" } });
    expect([long.status, await messageOf(long)]).toEqual([413, "That photo is too big."]);
    // Even reads nothing of a request that does not say how long it is.
    const unsaid = await send("Ann", { length: null });
    expect([unsaid.status, await messageOf(unsaid)]).toEqual([
      411,
      "That photo did not upload. Try again or remove it.",
    ]);
    const big = await send("Ann", { photo: jpeg(MAX_PHOTO_BYTES + 1) });
    expect([big.status, await messageOf(big)]).toEqual([400, "That photo is too big."]);
    expect(world.store.files.size).toBe(before);
  });
});

describe("the address that shows a photo", () => {
  /** A dinner of Ann's with one photo on it. */
  async function dinner() {
    const { id } = (await (await send("Ann")).json()) as { id: string };
    const me = (await ann.api.people.list({ groupId })).people.find(
      (person) => person.name === "Ann",
    )?.id as string;
    const entry = expense({
      amount: 1000,
      payers: [{ id: me, amount: 1000 }],
      split: { mode: "equal", people: [me] },
      photos: [id],
    });
    await ann.api.entry.add({ groupId, entryId: newId(), entry });
    return id;
  }

  it("shows the photo and its small copy to the group, to be asked for again each time", async () => {
    const id = await dinner();
    const full = await open("Ben", id);
    expect(full.status).toBe(200);
    expect(await bytesOf(full)).toEqual(jpeg(16, 1));
    expect(Object.fromEntries(full.headers)).toMatchObject({
      "cache-control": "private, no-cache",
      etag: `"${id}"`,
      "content-type": "image/jpeg",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    });
    const tile = await open("Ben", id, { tile: true });
    expect(await bytesOf(tile)).toEqual(jpeg(16, 2));
    expect(tile.headers.get("etag")).toBe(`"${id}-tile"`);
  });

  it("tells a browser that has the photo to show its own copy, without reading the file", async () => {
    const id = await dinner();
    const read = vi.spyOn(world.store, "get");
    const again = await open("Ben", id, { etag: `"${id}"` });
    expect([again.status, again.body, again.headers.get("etag")]).toEqual([304, null, `"${id}"`]);
    expect(again.headers.get("cache-control")).toBe("private, no-cache");
    expect(read).not.toHaveBeenCalled();
    // The copy of the other size is not the one that was asked for.
    expect((await open("Ben", id, { etag: `"${id}-tile"` })).status).toBe(200);
    read.mockRestore();
  });

  it("gives everybody else what a missing photo gets, even with a copy in their browser", async () => {
    const id = await dinner();
    const etag = `"${id}"`;
    const missing = async (response: Response) =>
      expect([
        response.status,
        response.headers.get("cache-control"),
        await response.text(),
      ]).toEqual([404, "no-store", "Not found"]);
    await missing(await open(null, id));
    await missing(await open(null, id, { etag }));
    await missing(await open("Eve", id, { etag }));
    await missing(await open("Ann", newId()));
    await missing(await open("Ann", "not-an-id"));
    // Ben had the photo open before Ann took him out of the group.
    const benId = (await ann.api.people.list({ groupId })).people.find(
      (person) => person.name === "Ben",
    )?.id as string;
    await ann.api.people.remove({ groupId, memberId: benId });
    await missing(await open("Ben", id, { etag }));
    expect((await send("Ben")).status).toBe(404);
  });

  it("has no photos where there is no place to keep them", async () => {
    const id = await dinner();
    kept.evenPhotos = null;
    expect((await open("Ann", id)).status).toBe(404);
    const refused = await send("Ann");
    expect([refused.status, await messageOf(refused)]).toEqual([404, "Even keeps no photos here."]);
    kept.evenPhotos = world.store;
    expect((await open("Ann", id)).status).toBe(200);
  });
});

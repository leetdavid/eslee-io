import { beforeAll, describe, expect, it } from "vitest";
import { appRouter, type createCaller } from "@/server/router";
import { type Account, expense, makeGroup, newId, openWorld, type World } from "../../test/world";

let world: World;
let ann: Account;
let groupId: string;
let entryId: string;
let memberId: string;
let inviteToken: string;

beforeAll(async () => {
  world = await openWorld();
  ann = await world.account("Ann");
  const group = await makeGroup(ann, ["Ben"]);
  groupId = group.groupId;
  inviteToken = group.inviteToken;
  memberId = group.idOf("Ben");
  entryId = newId();
  await ann.api.entry.add({ groupId, entryId, entry: dinner() });
});

const dinner = () =>
  expense({
    amount: 1000,
    payers: [{ id: memberId, amount: 1000 }],
    split: { mode: "equal", people: [memberId] },
  });

/** A valid call to every procedure that belongs to a group. A new one must be added here. */
const insideAGroup = (): Record<string, object> => ({
  "group.read": { groupId, count: 30 },
  "group.settings": { groupId },
  "group.change": { groupId, name: "Mine now", currency: "USD" },
  "group.leave": { groupId },
  "group.delete": { groupId },
  "people.list": { groupId },
  "people.add": { groupId, name: "Eve" },
  "people.remove": { groupId, memberId },
  "people.return": { groupId, memberId },
  "people.setAdmin": { groupId, memberId, isAdmin: true },
  "people.replaceInvite": { groupId },
  "entry.read": { groupId, entryId },
  "entry.add": { groupId, entryId: newId(), entry: dinner() },
  "entry.change": { groupId, entryId, version: 1, entry: dinner() },
  "entry.delete": { groupId, entryId },
  "entry.restore": { groupId, entryId },
  "entry.comment": { groupId, entryId, body: "hello" },
});

/** The rest need no group. They only ever reach the caller's own things. */
const outsideAGroup: Record<string, object | undefined> = {
  "group.list": undefined,
  "group.forms": undefined,
  "group.create": { name: "Trip", currency: "HKD", people: [] },
  "account.rename": { name: "Ann" },
  "account.delete": undefined,
  "invite.accept": { token: "x", memberId: null },
};
const PUBLIC = ["invite.read"];

type Caller = ReturnType<typeof createCaller>;
function call(caller: Caller, path: string, input: unknown): Promise<unknown> {
  const [router = "", procedure = ""] = path.split(".");
  const procedures = caller[router as keyof Caller] as unknown as Record<
    string,
    (input: unknown) => Promise<unknown>
  >;
  const run = procedures[procedure];
  if (!run) throw new Error(`No procedure ${path}`);
  return run(input);
}

/** Everything in the database that somebody could have changed. */
const snapshot = async () =>
  JSON.stringify([
    await ann.api.group.read({ groupId, count: 50 }),
    await ann.api.group.settings({ groupId }),
    await ann.api.people.list({ groupId }),
    await ann.api.entry.read({ groupId, entryId }),
  ]);

describe("access", () => {
  it("covers every procedure there is", () => {
    const known = [...Object.keys(insideAGroup()), ...Object.keys(outsideAGroup), ...PUBLIC];
    expect(Object.keys(appRouter._def.procedures).sort()).toEqual(known.sort());
  });

  it("tells an outsider that the group does not exist, whatever they ask, and changes nothing", async () => {
    const eve = await world.account("Eve");
    await makeGroup(eve);
    const before = await snapshot();
    for (const [path, input] of Object.entries(insideAGroup()))
      await expect(call(eve.api, path, input), path).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: "You cannot open this group.",
      });
    expect(await snapshot()).toBe(before);
    expect((await eve.api.group.list()).groups.map((group) => group.id)).not.toContain(groupId);
    expect((await eve.api.group.forms()).map((group) => group.id)).not.toContain(groupId);
  });

  it("answers the same for a group that was never there", async () => {
    const eve = await world.account("Eve");
    await expect(eve.api.group.read({ groupId: newId(), count: 30 })).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: "You cannot open this group.",
    });
  });

  it("asks everyone else to sign in", async () => {
    const before = await snapshot();
    for (const [path, input] of Object.entries({ ...insideAGroup(), ...outsideAGroup }))
      await expect(call(world.stranger, path, input), path).rejects.toMatchObject({
        code: "UNAUTHORIZED",
      });
    expect(await snapshot()).toBe(before);
  });

  it("does not reach another group's entries or people through your own group", async () => {
    const eve = await world.account("Eve");
    const own = await makeGroup(eve);
    const before = await snapshot();
    for (const [path, input] of Object.entries(insideAGroup())) {
      if (!("entryId" in input || "memberId" in input) || path === "entry.add") continue;
      await expect(
        call(eve.api, path, { ...input, groupId: own.groupId }),
        path,
      ).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
    // An expense in Eve's group cannot put somebody from Ann's group in debt.
    await expect(
      eve.api.entry.add({ groupId: own.groupId, entryId: newId(), entry: dinner() }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    // Nor can it take over an entry by sending its id.
    await expect(
      eve.api.entry.add({
        groupId: own.groupId,
        entryId,
        entry: expense({
          amount: 1,
          payers: [{ id: own.idOf("Eve"), amount: 1 }],
          split: { mode: "equal", people: [own.idOf("Eve")] },
        }),
      }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await snapshot()).toBe(before);
  });

  it("keeps admin work for admins", async () => {
    const ben = await world.account("Ben");
    await ben.api.invite.accept({ token: inviteToken, memberId });
    const inputs = insideAGroup();
    for (const path of [
      "group.delete",
      "people.remove",
      "people.return",
      "people.setAdmin",
      "people.replaceInvite",
    ])
      await expect(call(ben.api, path, inputs[path]), path).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
  });

  it("closes the group to somebody who was taken out", async () => {
    const cat = await world.account("Cat");
    await cat.api.invite.accept({ token: inviteToken, memberId: null });
    const { people } = await cat.api.people.list({ groupId });
    const catId = people.find((person) => person.isYou)?.id ?? "";
    await ann.api.people.remove({ groupId, memberId: catId });
    await expect(cat.api.group.read({ groupId, count: 30 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
    expect((await cat.api.group.list()).groups).toEqual([]);
    // The link they came in by stopped working with them.
    await expect(
      cat.api.invite.accept({ token: inviteToken, memberId: null }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

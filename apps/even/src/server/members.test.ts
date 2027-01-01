import { beforeAll, describe, expect, it } from "vitest";
import { membersOf } from "@/server/members";
import {
  type Account,
  balances,
  expense,
  makeGroup,
  newId,
  openWorld,
  type World,
} from "../../test/world";

let world: World;
let ann: Account;

beforeAll(async () => {
  world = await openWorld();
  ann = await world.account("Ann");
});

const peopleIn = async (account: Account, groupId: string) =>
  (await account.api.people.list({ groupId })).people;

describe("joining", () => {
  it("gives a name and its balance to the person who takes it", async () => {
    const { groupId, inviteToken, idOf } = await makeGroup(ann, ["Ben"]);
    await ann.api.entry.add({
      groupId,
      entryId: newId(),
      entry: expense({
        amount: 1000,
        payers: [{ id: idOf("Ann"), amount: 1000 }],
        split: { mode: "equal", people: [idOf("Ann"), idOf("Ben")] },
      }),
    });
    const ben = await world.account("Benjamin");
    expect(await ben.api.invite.read({ token: inviteToken })).toEqual({
      name: "Trip",
      peopleCount: 2,
      free: [{ id: idOf("Ben"), name: "Ben" }],
      groupId: null,
    });
    await ben.api.invite.accept({ token: inviteToken, memberId: idOf("Ben") });
    expect(await balances(ben, groupId)).toEqual(["Benjamin pays Ann 500"]);
    expect(await ben.api.invite.read({ token: inviteToken })).toMatchObject({ free: [], groupId });
  });

  it("does not show names to somebody who is not signed in", async () => {
    const { inviteToken } = await makeGroup(ann, ["Ben"]);
    expect(await world.stranger.invite.read({ token: inviteToken })).toEqual({
      name: "Trip",
      peopleCount: 2,
      free: [],
      groupId: null,
    });
  });

  it("gives one name to one person, and nobody two", async () => {
    const { groupId, inviteToken, idOf } = await makeGroup(ann, ["Ben"]);
    const ben = await world.account("Ben");
    const eve = await world.account("Eve");
    await ben.api.invite.accept({ token: inviteToken, memberId: idOf("Ben") });
    await expect(
      eve.api.invite.accept({ token: inviteToken, memberId: idOf("Ben") }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    await ben.api.invite.accept({ token: inviteToken, memberId: null });
    await eve.api.invite.accept({ token: inviteToken, memberId: null });
    expect((await peopleIn(ann, groupId)).map((person) => person.name)).toEqual([
      "Ann",
      "Ben",
      "Eve",
    ]);
  });

  it("stops a replaced link", async () => {
    const { groupId, inviteToken } = await makeGroup(ann);
    const next = await ann.api.people.replaceInvite({ groupId });
    expect(next.inviteToken).not.toBe(inviteToken);
    const eve = await world.account("Eve");
    for (const attempt of [
      eve.api.invite.read({ token: inviteToken }),
      eve.api.invite.accept({ token: inviteToken, memberId: null }),
    ])
      await expect(attempt).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("people", () => {
  it("adds a name once, and drops repeats when a group starts", async () => {
    const { groupId } = await makeGroup(ann, ["Ben", "ben", "ANN"]);
    expect((await peopleIn(ann, groupId)).map((person) => person.name)).toEqual(["Ann", "Ben"]);
    await expect(ann.api.people.add({ groupId, name: " BEN " })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
  });

  it("stops at fifty people", async () => {
    const names = Array.from({ length: 49 }, (_, index) => `Person ${index}`);
    const { groupId } = await makeGroup(ann, names);
    await expect(ann.api.people.add({ groupId, name: "One more" })).rejects.toThrow("50 people");
  });

  it("stops at a hundred groups for one account, by starting or by joining", async () => {
    const dan = await world.account("Dan");
    for (let count = 0; count < 100; count++) await makeGroup(dan);
    await expect(makeGroup(dan)).rejects.toThrow("100 groups");
    const { inviteToken } = await makeGroup(ann);
    await expect(dan.api.invite.accept({ token: inviteToken, memberId: null })).rejects.toThrow(
      "100 groups",
    );
  });

  it("keeps the balance of somebody who was taken out, and lets them settle it", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const split = { mode: "equal", people: [idOf("Ann"), idOf("Ben")] } as const;
    const entryId = newId();
    const entry = expense({
      amount: 1000,
      payers: [{ id: idOf("Ann"), amount: 1000 }],
      split: { ...split, people: [...split.people] },
    });
    await ann.api.entry.add({ groupId, entryId, entry });
    await ann.api.people.remove({ groupId, memberId: idOf("Ben") });
    expect(await balances(ann, groupId)).toEqual(["Ben pays Ann 500"]);
    // Ben stays in the expense he shared, but cannot be put in a new one.
    await ann.api.entry.change({
      groupId,
      entryId,
      version: 1,
      entry: { ...entry, note: "Paid in cash" },
    });
    await expect(ann.api.entry.add({ groupId, entryId: newId(), entry })).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    await ann.api.entry.add({
      groupId,
      entryId: newId(),
      entry: {
        kind: "payment",
        amount: 500,
        currency: "HKD",
        date: "2026-12-20",
        note: "",
        from: idOf("Ben"),
        to: idOf("Ann"),
      },
    });
    expect(await balances(ann, groupId)).toEqual([]);
  });

  it("puts somebody back with their name free again", async () => {
    const { groupId, inviteToken, idOf } = await makeGroup(ann, ["Ben"]);
    const ben = await world.account("Ben");
    await ben.api.invite.accept({ token: inviteToken, memberId: idOf("Ben") });
    await ann.api.people.remove({ groupId, memberId: idOf("Ben") });
    await ann.api.people.return({ groupId, memberId: idOf("Ben") });
    await expect(ben.api.people.list({ groupId })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const people = await ann.api.people.list({ groupId });
    await ben.api.invite.accept({ token: people.inviteToken, memberId: idOf("Ben") });
    expect((await peopleIn(ben, groupId)).filter((person) => person.isYou)).toHaveLength(1);
  });
});

describe("admins", () => {
  it("always leaves one", async () => {
    const { groupId, inviteToken, idOf } = await makeGroup(ann, ["Ben", "Cat"]);
    await expect(
      ann.api.people.setAdmin({ groupId, memberId: idOf("Ann"), isAdmin: false }),
    ).rejects.toThrow("at least one admin");
    await expect(
      ann.api.people.setAdmin({ groupId, memberId: idOf("Ben"), isAdmin: true }),
    ).rejects.toThrow("has to join");
    await expect(ann.api.group.leave({ groupId })).rejects.toThrow("delete it instead");

    const ben = await world.account("Ben");
    const cat = await world.account("Cat");
    await ben.api.invite.accept({ token: inviteToken, memberId: idOf("Ben") });
    await cat.api.invite.accept({ token: inviteToken, memberId: idOf("Cat") });
    await ann.api.group.leave({ groupId });
    expect(
      (await peopleIn(cat, groupId)).filter((person) => person.isAdmin).map((p) => p.name),
    ).toEqual(["Ben"]);
    await ben.api.group.delete({ groupId });
    await expect(cat.api.people.list({ groupId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("two admins at the same moment", () => {
  const twoAdmins = async () => {
    const group = await makeGroup(ann, ["Ben", "Cat"]);
    const ben = await world.account("Ben");
    const memberId = group.idOf("Ben");
    await ben.api.invite.accept({ token: group.inviteToken, memberId });
    await ann.api.people.setAdmin({ groupId: group.groupId, memberId, isAdmin: true });
    return { ...group, ben };
  };
  const codes = (results: PromiseSettledResult<unknown>[]) =>
    results.map((result) => (result.status === "fulfilled" ? "ok" : result.reason.code));
  const admins = async (groupId: string) =>
    (await membersOf(world.db, groupId)).filter((person) => person.isAdmin && !person.removedAt);

  it("lets only the first one remove the other", async () => {
    const { groupId, idOf, ben } = await twoAdmins();
    const results = await Promise.allSettled([
      ann.api.people.remove({ groupId, memberId: idOf("Ben") }),
      ben.api.people.remove({ groupId, memberId: idOf("Ann") }),
    ]);
    expect(codes(results)).toEqual(["ok", "FORBIDDEN"]);
    expect((await admins(groupId)).map((person) => person.name)).toEqual(["Ann"]);
  });

  it("gives somebody who was just taken out no way back in", async () => {
    const { groupId, idOf, ben } = await twoAdmins();
    const results = await Promise.allSettled([
      ann.api.people.remove({ groupId, memberId: idOf("Ben") }),
      ben.api.people.replaceInvite({ groupId }),
      ben.api.people.setAdmin({ groupId, memberId: idOf("Ann"), isAdmin: false }),
      ben.api.people.return({ groupId, memberId: idOf("Ben") }),
      ben.api.group.delete({ groupId }),
    ]);
    expect(codes(results)).toEqual(["ok", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN", "FORBIDDEN"]);
    expect((await admins(groupId)).map((person) => person.name)).toEqual(["Ann"]);
  });
});

describe("accounts", () => {
  it("carries a new name into every group", async () => {
    const dan = await world.account("Dan");
    const { groupId } = await makeGroup(dan);
    await dan.api.account.rename({ name: "Daniel" });
    expect((await peopleIn(dan, groupId)).map((person) => person.name)).toEqual(["Daniel"]);
  });

  it("leaves shared groups working when an account is deleted", async () => {
    const dan = await world.account("Dan");
    const eve = await world.account("Eve");
    const shared = await makeGroup(dan, ["Eve"]);
    await eve.api.invite.accept({ token: shared.inviteToken, memberId: shared.idOf("Eve") });
    await dan.api.entry.add({
      groupId: shared.groupId,
      entryId: newId(),
      entry: expense({
        amount: 1000,
        payers: [{ id: shared.idOf("Dan"), amount: 1000 }],
        split: { mode: "equal", people: [shared.idOf("Eve")] },
      }),
    });
    const alone = await makeGroup(dan, ["Somebody"]);
    await dan.api.account.delete();

    expect(await balances(eve, shared.groupId)).toEqual(["Eve pays Dan 1000"]);
    expect((await peopleIn(eve, shared.groupId)).find((person) => person.isYou)?.isAdmin).toBe(
      true,
    );
    await expect(eve.api.invite.read({ token: alone.inviteToken })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

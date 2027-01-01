import { EvenShare } from "@eslee/db/even";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { EntryInput } from "@/lib/entry-input";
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

describe("expenses and payments", () => {
  it("settles the Seoul trip", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Mina", "Theo", "Priya"], "KRW");
    const all = ["Ann", "Mina", "Theo", "Priya"].map(idOf);
    const add = (amount: number, paid: Record<string, number>, people = all) =>
      ann.api.entry.add({
        groupId,
        entryId: newId(),
        entry: expense({
          amount,
          currency: "KRW",
          payers: Object.entries(paid).map(([name, part]) => ({ id: idOf(name), amount: part })),
          split: { mode: "equal", people },
        }),
      });
    await add(24000, { Ann: 24000 });
    await add(9000, { Priya: 9000 }, all.slice(1));
    await add(612000, { Mina: 306000, Theo: 306000 });
    await ann.api.entry.add({
      groupId,
      entryId: newId(),
      entry: {
        kind: "payment",
        amount: 50000,
        currency: "KRW",
        date: "2026-12-13",
        note: "",
        from: idOf("Theo"),
        to: idOf("Mina"),
      },
    });
    await add(38000, { Ann: 38000 });
    await add(96000, { Mina: 96000 });
    expect(await balances(ann, groupId, "KRW")).toEqual([
      "Priya pays Theo 160500",
      "Ann pays Mina 130500",
      "Priya pays Mina 26000",
    ]);
  });

  it("keeps currencies apart", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const people = [idOf("Ann"), idOf("Ben")];
    for (const [currency, payer] of [
      ["HKD", "Ann"],
      ["KRW", "Ben"],
    ] as const)
      await ann.api.entry.add({
        groupId,
        entryId: newId(),
        entry: expense({
          amount: 1000,
          currency,
          payers: [{ id: idOf(payer), amount: 1000 }],
          split: { mode: "equal", people },
        }),
      });
    expect(await balances(ann, groupId, "HKD")).toEqual(["Ben pays Ann 500"]);
    expect(await balances(ann, groupId, "KRW")).toEqual(["Ann pays Ben 500"]);
    const home = await ann.api.group.list();
    const mine = home.groups.find((group) => group.id === groupId);
    expect(mine?.payments.map(({ currency, youPay }) => [currency, youPay])).toEqual([
      ["HKD", false],
      ["KRW", true],
    ]);
  });

  it("stores shares that add up to the amount, for every split", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben", "Cat"]);
    const ids = ["Ann", "Ben", "Cat"].map(idOf);
    const splits: Extract<EntryInput, { kind: "expense" }>["split"][] = [
      { mode: "equal", people: ids },
      {
        mode: "percent",
        people: ids.map((id, index) => ({ id, percent: index === 0 ? 3334 : 3333 })),
      },
      { mode: "exact", people: ids.map((id, index) => ({ id, amount: [1, 2, 9998][index] ?? 0 })) },
    ];
    for (const split of splits) {
      const entryId = newId();
      await ann.api.entry.add({
        groupId,
        entryId,
        entry: expense({ amount: 10001, payers: [{ id: idOf("Ben"), amount: 10001 }], split }),
      });
      const rows = await world.db.select().from(EvenShare).where(eq(EvenShare.entryId, entryId));
      expect(rows.reduce((sum, row) => sum + (row.owed ?? 0), 0)).toBe(10001);
      expect(rows.reduce((sum, row) => sum + (row.paid ?? 0), 0)).toBe(10001);
    }
  });

  it("refuses a split that does not add up, and saves nothing", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const entry = expense({
      amount: 1000,
      payers: [{ id: idOf("Ann"), amount: 1000 }],
      split: { mode: "exact", people: [{ id: idOf("Ben"), amount: 900 }] },
    });
    await expect(ann.api.entry.add({ groupId, entryId: newId(), entry })).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "HK$1.00 is missing. Shares have to add up to HK$10.00.",
    });
    expect((await ann.api.group.read({ groupId, count: 30 })).entries).toEqual([]);
  });

  it("adds an expense once, however often the form is sent", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const entryId = newId();
    const entry = expense({
      amount: 1000,
      payers: [{ id: idOf("Ann"), amount: 1000 }],
      split: { mode: "equal", people: [idOf("Ann"), idOf("Ben")] },
    });
    await Promise.all([1, 2, 3].map(() => ann.api.entry.add({ groupId, entryId, entry })));
    expect((await ann.api.group.read({ groupId, count: 30 })).entries).toHaveLength(1);
    expect(await balances(ann, groupId)).toEqual(["Ben pays Ann 500"]);
    expect((await ann.api.entry.read({ groupId, entryId })).activity).toHaveLength(1);
  });

  it("says so when the form is sent again with something changed", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const entryId = newId();
    const entry = (amount: number, people = [idOf("Ann"), idOf("Ben")]) =>
      expense({
        amount,
        payers: [{ id: idOf("Ann"), amount }],
        split: { mode: "equal", people },
      });
    await ann.api.entry.add({ groupId, entryId, entry: entry(1000) });
    for (const other of [entry(9900), entry(1000, [idOf("Ben")])])
      await expect(ann.api.entry.add({ groupId, entryId, entry: other })).rejects.toMatchObject({
        code: "CONFLICT",
      });
    expect(await balances(ann, groupId)).toEqual(["Ben pays Ann 500"]);
  });

  it("does not let an edit overwrite one it never saw", async () => {
    const { groupId, idOf, inviteToken } = await makeGroup(ann, ["Ben"]);
    const ben = await world.account("Ben");
    await ben.api.invite.accept({ token: inviteToken, memberId: idOf("Ben") });
    const entryId = newId();
    const entry = (amount: number) =>
      expense({
        amount,
        payers: [{ id: idOf("Ann"), amount }],
        split: { mode: "equal", people: [idOf("Ann"), idOf("Ben")] },
      });
    await ann.api.entry.add({ groupId, entryId, entry: entry(1000) });
    await ben.api.entry.change({ groupId, entryId, version: 1, entry: entry(2000) });
    await expect(
      ann.api.entry.change({ groupId, entryId, version: 1, entry: entry(3000) }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await balances(ann, groupId)).toEqual(["Ben pays Ann 1000"]);

    const read = await ann.api.entry.read({ groupId, entryId });
    expect(read.version).toBe(2);
    const [, change] = read.activity;
    expect(change).toMatchObject({
      memberId: idOf("Ben"),
      action: "changed",
      detail: [
        {
          field: "amount",
          from: { amount: 1000, currency: "HKD" },
          to: { amount: 2000, currency: "HKD" },
        },
      ],
    });
  });

  it("records what an edit changed, and nothing when it changed nothing", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben", "Cat"]);
    const entryId = newId();
    const base = expense({
      amount: 900,
      payers: [{ id: idOf("Ann"), amount: 900 }],
      split: { mode: "equal", people: [idOf("Ann"), idOf("Ben")] },
    }) as Extract<EntryInput, { kind: "expense" }>;
    await ann.api.entry.add({ groupId, entryId, entry: base });
    await ann.api.entry.change({ groupId, entryId, version: 1, entry: base });
    await ann.api.entry.change({
      groupId,
      entryId,
      version: 1,
      entry: {
        ...base,
        title: "Lunch",
        date: "2026-12-15",
        category: "groceries",
        note: "With tip",
        payers: [{ id: idOf("Cat"), amount: 900 }],
        split: { mode: "equal", people: [idOf("Ann"), idOf("Cat")] },
      },
    });
    const { activity } = await ann.api.entry.read({ groupId, entryId });
    expect(activity).toHaveLength(2);
    expect(activity[1]).toMatchObject({
      detail: [
        { field: "title", from: "Dinner", to: "Lunch" },
        { field: "date", from: "2026-12-14", to: "2026-12-15" },
        { field: "category", from: "food", to: "groceries" },
        { field: "note" },
        { field: "payers" },
        { field: "split" },
      ],
    });
  });

  it("does not take the order rows come back in for a change", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const entryId = newId();
    const entry = expense({
      amount: 1000,
      payers: [{ id: idOf("Ann"), amount: 1000 }],
      split: {
        mode: "percent",
        people: [
          { id: idOf("Ann"), percent: 3000 },
          { id: idOf("Ben"), percent: 7000 },
        ],
      },
    });
    await ann.api.entry.add({ groupId, entryId, entry });
    // An updated row moves to the end of the table.
    await world.db
      .update(EvenShare)
      .set({ percent: 3000 })
      .where(and(eq(EvenShare.entryId, entryId), eq(EvenShare.memberId, idOf("Ann"))));
    await ann.api.entry.change({ groupId, entryId, version: 1, entry });
    expect((await ann.api.entry.read({ groupId, entryId })).version).toBe(1);
  });

  it("takes a deleted expense out of every balance until it is restored", async () => {
    const { groupId, idOf } = await makeGroup(ann, ["Ben"]);
    const entryId = newId();
    await ann.api.entry.add({
      groupId,
      entryId,
      entry: expense({
        amount: 1000,
        payers: [{ id: idOf("Ann"), amount: 1000 }],
        split: { mode: "equal", people: [idOf("Ben")] },
      }),
    });
    await ann.api.entry.delete({ groupId, entryId });
    await ann.api.entry.delete({ groupId, entryId });
    expect(await balances(ann, groupId)).toEqual([]);
    const { deleted } = await ann.api.group.settings({ groupId });
    expect(deleted).toMatchObject([{ id: entryId, deletedBy: idOf("Ann") }]);
    await ann.api.entry.restore({ groupId, entryId });
    expect(await balances(ann, groupId)).toEqual(["Ben pays Ann 1000"]);
    const { activity } = await ann.api.entry.read({ groupId, entryId });
    expect(activity.map((item) => item.kind === "change" && item.action)).toEqual([
      "added",
      "deleted",
      "restored",
    ]);
  });

  it("shows comments beside changes in the order they happened", async () => {
    const { groupId, idOf } = await makeGroup(ann);
    const entryId = newId();
    await ann.api.entry.add({
      groupId,
      entryId,
      entry: expense({
        amount: 1,
        payers: [{ id: idOf("Ann"), amount: 1 }],
        split: { mode: "equal", people: [idOf("Ann")] },
      }),
    });
    await ann.api.entry.comment({ groupId, entryId, body: "  Receipt is in the drawer.  " });
    await expect(ann.api.entry.comment({ groupId, entryId, body: " " })).rejects.toThrow();
    await ann.api.entry.delete({ groupId, entryId });
    const { activity } = await ann.api.entry.read({ groupId, entryId });
    expect(activity.map((item) => (item.kind === "comment" ? item.body : item.action))).toEqual([
      "added",
      "Receipt is in the drawer.",
      "deleted",
    ]);
  });

  it("pages through a long list, newest first", async () => {
    const { groupId, idOf } = await makeGroup(ann);
    for (let day = 1; day <= 45; day++)
      await ann.api.entry.add({
        groupId,
        entryId: newId(),
        entry: expense({
          amount: day,
          date: `2026-${day <= 28 ? "10" : "11"}-${String(day <= 28 ? day : day - 28).padStart(2, "0")}`,
          payers: [{ id: idOf("Ann"), amount: day }],
          split: { mode: "equal", people: [idOf("Ann")] },
        }),
      });
    const first = await ann.api.group.read({ groupId, count: 30 });
    expect(first.entries).toHaveLength(30);
    expect(first.entries[0]?.date).toBe("2026-11-17");
    expect(first.hasOlder).toBe(true);
    const all = await ann.api.group.read({ groupId, count: 60 });
    expect(all.entries).toHaveLength(45);
    expect(all.hasOlder).toBe(false);
  });
});

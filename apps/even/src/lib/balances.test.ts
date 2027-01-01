import { describe, expect, it } from "vitest";
import { bubbleAt, type Net, transfersFor } from "@/lib/balances";

const nets = (values: Record<string, number>): Net[] =>
  Object.entries(values).map(([memberId, net]) => ({ memberId, net }));

/** What is left of each balance once the payments are made. */
function settle(before: Net[]) {
  const left = new Map(before.map(({ memberId, net }) => [memberId, net]));
  for (const { from, to, amount } of transfersFor(before)) {
    left.set(from, (left.get(from) ?? 0) + amount);
    left.set(to, (left.get(to) ?? 0) - amount);
  }
  return [...left.values()];
}

describe("transfersFor", () => {
  it("settles the Seoul trip in three payments", () => {
    expect(
      transfersFor(nets({ david: -130500, mina: 156500, theo: 160500, priya: -186500 })),
    ).toEqual([
      { from: "priya", to: "theo", amount: 160500 },
      { from: "david", to: "mina", amount: 130500 },
      { from: "priya", to: "mina", amount: 26000 },
    ]);
  });

  it("has nothing to do when everyone is even", () => {
    expect(transfersFor([])).toEqual([]);
    expect(transfersFor(nets({ a: 0, b: 0 }))).toEqual([]);
  });

  it("breaks ties by member order", () => {
    expect(transfersFor(nets({ a: -50, b: -50, c: 100 })).map((t) => t.from)).toEqual(["a", "b"]);
  });

  it("always brings everyone to zero in fewer payments than people", () => {
    let state = 11;
    const next = (below: number) => {
      state = (state * 1103515245 + 12345) % 2147483648;
      return Math.floor((state / 2147483648) * below);
    };
    for (let run = 0; run < 3000; run++) {
      const people = 2 + next(20);
      const values = Array.from({ length: people - 1 }, () => next(2_000_001) - 1_000_000);
      const before = [...values, -values.reduce((a, b) => a + b, 0)].map((net, index) => ({
        memberId: String(index),
        net,
      }));
      const transfers = transfersFor(before);
      expect(settle(before).every((net) => net === 0)).toBe(true);
      expect(transfers.length).toBeLessThan(people);
      expect(transfers.every((t) => t.amount > 0 && t.from !== t.to)).toBe(true);
    }
  });
});

describe("bubbleAt", () => {
  it("sits in the middle when even and stays inside the vial", () => {
    expect(bubbleAt(0, 0)).toBe(50);
    expect(bubbleAt(0, 100)).toBe(50);
    expect(bubbleAt(100, 100)).toBe(88);
    expect(bubbleAt(-100, 100)).toBe(12);
  });
});

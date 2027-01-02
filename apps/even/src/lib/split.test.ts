import { describe, expect, it } from "vitest";
import { MAX_AMOUNT } from "@/lib/money";
import { allocate, type Share, type Split, SplitError, sharesOf } from "@/lib/split";

const sum = (values: (number | null)[]) => values.reduce<number>((acc, v) => acc + (v ?? 0), 0);

/** A repeatable stream of numbers, so a failure can be run again. */
function random(seed: number) {
  let state = seed;
  return (below: number) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * below);
  };
}

describe("allocate", () => {
  it("gives the units left over to the first in line", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(200, [1, 1, 1])).toEqual([67, 67, 66]);
    expect(allocate(1, [1, 1, 1])).toEqual([1, 0, 0]);
  });

  it("gives them first to whoever lost the most to rounding", () => {
    // 10.05 at 50/25/25 is 5.025, 2.5125 and 2.5125: one cent left, lost .5 against .25.
    expect(allocate(1005, [5000, 2500, 2500])).toEqual([503, 251, 251]);
    // 100.50: 50.25 exactly, then two halves tie and the first takes the cent.
    expect(allocate(10050, [5000, 2500, 2500])).toEqual([5025, 2513, 2512]);
  });

  it("gives a weight of zero nothing", () => {
    expect(allocate(101, [0, 1, 1])).toEqual([0, 51, 50]);
  });

  it("refuses to divide by nobody", () => {
    expect(() => allocate(100, [])).toThrow();
    expect(() => allocate(100, [0, 0])).toThrow();
  });

  it("always adds up, and never moves anyone by a whole unit", () => {
    const next = random(7);
    for (let run = 0; run < 20_000; run++) {
      const weights = Array.from({ length: 1 + next(12) }, () => next(10_000));
      if (sum(weights) === 0) continue;
      const total = run % 3 === 0 ? MAX_AMOUNT - next(1000) : 1 + next(100_000);
      const parts = allocate(total, weights);
      expect(sum(parts)).toBe(total);
      parts.forEach((part, index) => {
        // |part - total * weight / sum| < 1, without leaving integers.
        const scaled = BigInt(part) * BigInt(sum(weights));
        const exact = BigInt(total) * BigInt(weights[index] ?? 0);
        const gap = scaled > exact ? scaled - exact : exact - scaled;
        expect(gap < BigInt(sum(weights))).toBe(true);
      });
    }
  });
});

describe("sharesOf", () => {
  const everyone = ["ann", "ben", "cat", "dan"];
  const owes = (shares: Share[]) => Object.fromEntries(shares.map((s) => [s.memberId, s.owed]));
  const make = (amount: number, payers: [string, number][], split: Split, currency = "HKD") =>
    sharesOf({
      amount,
      currency,
      payers: payers.map(([id, paid]) => ({ id, amount: paid })),
      split,
      everyone,
    });

  it("gives the leftover cent to the payer, wherever they are in the list", () => {
    const split: Split = { mode: "equal", people: ["ann", "ben", "cat"] };
    expect(owes(make(10000, [["ann", 10000]], split))).toEqual({ ann: 3334, ben: 3333, cat: 3333 });
    expect(owes(make(10000, [["cat", 10000]], split))).toEqual({ ann: 3333, ben: 3333, cat: 3334 });
  });

  it("gives it to the first person when the payer is not in the split", () => {
    const split: Split = { mode: "equal", people: ["cat", "ben", "ann"] };
    const shares = make(10000, [["dan", 10000]], split);
    expect(owes(shares)).toEqual({ ann: 3334, ben: 3333, cat: 3333, dan: null });
    expect(shares.find((s) => s.memberId === "dan")).toEqual({
      memberId: "dan",
      paid: 10000,
      owed: null,
      percent: null,
    });
  });

  it("does not depend on the order people were ticked in", () => {
    const one = make(1001, [["ben", 1001]], { mode: "equal", people: ["ann", "ben", "cat"] });
    const two = make(1001, [["ben", 1001]], { mode: "equal", people: ["cat", "ben", "ann"] });
    expect(one).toEqual(two);
  });

  it("splits won without inventing decimals", () => {
    const split: Split = { mode: "equal", people: ["ann", "ben", "cat"] };
    expect(owes(make(100, [["ann", 100]], split, "KRW"))).toEqual({ ann: 34, ben: 33, cat: 33 });
  });

  it("keeps the percentages that were typed", () => {
    const shares = make(10050, [["ann", 10050]], {
      mode: "percent",
      people: [
        { id: "ann", percent: 5000 },
        { id: "ben", percent: 2500 },
        { id: "cat", percent: 2500 },
      ],
    });
    expect(shares.map((s) => [s.owed, s.percent])).toEqual([
      [5025, 5000],
      [2513, 2500],
      [2512, 2500],
    ]);
  });

  it("takes several payers", () => {
    const shares = make(
      612000,
      [
        ["ben", 306000],
        ["cat", 306000],
      ],
      { mode: "equal", people: everyone },
      "KRW",
    );
    expect(sum(shares.map((s) => s.paid))).toBe(612000);
    expect(owes(shares)).toEqual({ ann: 153000, ben: 153000, cat: 153000, dan: 153000 });
  });

  it("says what to add or remove, with the exact amount", () => {
    const percent = (...values: number[]): Split => ({
      mode: "percent",
      people: values.map((value, i) => ({ id: everyone[i] ?? "", percent: value })),
    });
    const message = (run: () => unknown) => {
      try {
        run();
      } catch (error) {
        return (error as Error).message;
      }
    };
    expect(message(() => make(100, [["ann", 100]], percent(5000, 4000)))).toBe("Add 10%.");
    expect(message(() => make(100, [["ann", 100]], percent(5000, 5001)))).toBe("Remove 0.01%.");
    const exact = (amount: number): Split => ({ mode: "exact", people: [{ id: "ann", amount }] });
    expect(message(() => make(100, [["ann", 100]], exact(99)))).toBe("Add HK$0.01.");
    expect(message(() => make(100, [["ann", 100]], exact(101)))).toBe("Remove HK$0.01.");
    const equal: Split = { mode: "equal", people: ["ann"] };
    expect(message(() => make(100, [["ann", 99]], equal))).toBe("Add HK$0.01.");
    expect(message(() => make(100, [["ann", 101]], equal))).toBe("Remove HK$0.01.");
  });

  it("asks for the amount when shares are typed before it", () => {
    const exact: Split = { mode: "exact", people: [{ id: "ann", amount: 10 }] };
    expect(() => make(0, [["ann", 0]], exact)).toThrow("Enter the amount first.");
    expect(() => make(0, [["ann", 10]], { mode: "equal", people: ["ann"] })).toThrow(
      "Enter the amount first.",
    );
  });

  it("refuses a split with nobody, strangers or repeats", () => {
    const equal = (...people: string[]): Split => ({ mode: "equal", people });
    expect(() => make(100, [["ann", 100]], equal())).toThrow(SplitError);
    expect(() => make(100, [], equal("ann"))).toThrow(SplitError);
    expect(() => make(100, [["eve", 100]], equal("ann"))).toThrow();
    expect(() => make(100, [["ann", 100]], equal("eve"))).toThrow();
    expect(() => make(100, [["ann", 100]], equal("ann", "ann"))).toThrow();
  });
});

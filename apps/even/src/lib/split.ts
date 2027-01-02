import { formatMoney, formatPercent } from "@/lib/money";

/** How an expense is divided. Percentages are in hundredths, so 100% is 10000. */
export type Split =
  | { mode: "equal"; people: string[] }
  | { mode: "percent"; people: { id: string; percent: number }[] }
  | { mode: "exact"; people: { id: string; amount: number }[] };

export type Payer = { id: string; amount: number };

/** What one person paid and owes. Null means they did not pay, or are not in the split. */
export type Share = {
  memberId: string;
  paid: number | null;
  owed: number | null;
  percent: number | null;
};

/** A split that cannot be saved. The message is written for the person filling in the form. */
export class SplitError extends Error {
  constructor(
    readonly field: "payers" | "split",
    message: string,
  ) {
    super(message);
  }
}

/**
 * Divides a total by weight so that the parts add up to it exactly.
 *
 * Every part is rounded down. The units left over go out one each, first to the
 * parts that lost the most to rounding; equal losses go to whoever is listed first.
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((acc, weight) => acc + BigInt(weight), 0n);
  if (sum <= 0n) throw new Error("Nothing to divide by");
  const parts = weights.map((weight) => {
    const exact = BigInt(total) * BigInt(weight);
    return { amount: exact / sum, lost: exact % sum };
  });
  let left = BigInt(total) - parts.reduce((acc, part) => acc + part.amount, 0n);
  // Array.prototype.sort keeps the order of equal elements.
  for (const part of [...parts].sort((a, b) =>
    a.lost === b.lost ? 0 : a.lost > b.lost ? -1 : 1,
  )) {
    if (left === 0n) break;
    part.amount += 1n;
    left -= 1n;
  }
  return parts.map((part) => Number(part.amount));
}

/**
 * Works out who paid and who owes what. `everyone` is the group in member order.
 *
 * Leftover units go to whoever paid first, then down the member list.
 */
export function sharesOf(input: {
  amount: number;
  currency: string;
  payers: Payer[];
  split: Split;
  everyone: string[];
}): Share[] {
  const { amount, currency, payers, split, everyone } = input;
  const money = (value: number) => formatMoney(value, currency);
  const paid = new Map(payers.map((payer) => [payer.id, payer.amount]));
  const inSplit = split.people.map((person) => (typeof person === "string" ? person : person.id));

  if (split.mode === "equal" && inSplit.length === 0)
    throw new SplitError("split", "Choose at least one person.");
  if (paid.size !== payers.length || new Set(inSplit).size !== inSplit.length)
    throw new Error("A person is listed twice");
  const known = new Set(everyone);
  if ([...paid.keys(), ...inSplit].some((id) => !known.has(id)))
    throw new Error("Somebody is not in this group");

  const totalPaid = payers.reduce((sum, payer) => sum + payer.amount, 0);
  if (totalPaid !== amount) throw new SplitError("payers", offBy(totalPaid, amount, money));

  const firstInLine = (a: string, b: string) =>
    Number(paid.has(b)) - Number(paid.has(a)) || everyone.indexOf(a) - everyone.indexOf(b);
  const owed = new Map<string, { owed: number; percent: number | null }>();

  if (split.mode === "equal") {
    const people = [...split.people].sort(firstInLine);
    const parts = allocate(
      amount,
      people.map(() => 1),
    );
    people.forEach((id, index) => {
      owed.set(id, { owed: parts[index] ?? 0, percent: null });
    });
  } else if (split.mode === "percent") {
    const total = split.people.reduce((sum, person) => sum + person.percent, 0);
    if (total !== 10_000)
      throw new SplitError(
        "split",
        offBy(total, 10_000, (n) => `${formatPercent(n)}%`),
      );
    const people = [...split.people].sort((a, b) => firstInLine(a.id, b.id));
    const parts = allocate(
      amount,
      people.map((person) => person.percent),
    );
    people.forEach((person, index) => {
      owed.set(person.id, { owed: parts[index] ?? 0, percent: person.percent });
    });
  } else {
    const total = split.people.reduce((sum, person) => sum + person.amount, 0);
    if (total !== amount) throw new SplitError("split", offBy(total, amount, money));
    for (const person of split.people) owed.set(person.id, { owed: person.amount, percent: null });
  }

  return everyone
    .filter((id) => paid.has(id) || owed.has(id))
    .map((id) => ({
      memberId: id,
      paid: paid.get(id) ?? null,
      owed: owed.get(id)?.owed ?? null,
      percent: owed.get(id)?.percent ?? null,
    }));
}

/** What a list says when there is no total for it to add up to. */
export const NO_AMOUNT = "Enter the amount first.";

/** What to type next, with the exact amount: the line under a list that does not add up. */
function offBy(total: number, target: number, show: (value: number) => string): string {
  if (target === 0) return NO_AMOUNT;
  return total < target ? `Add ${show(target - total)}.` : `Remove ${show(total - target)}.`;
}

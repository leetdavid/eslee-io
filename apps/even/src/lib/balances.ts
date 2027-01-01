/** What one person is owed (above zero) or owes (below zero) in one currency. */
export type Net = { memberId: string; net: number };

export type Transfer = { from: string; to: string; amount: number };

/**
 * The payments that bring everyone in one currency to zero: the person who owes the
 * most pays the person who is owed the most, until nothing is left. Each payment
 * settles at least one person, so a group of n people needs at most n - 1.
 */
export function transfersFor(nets: Net[]): Transfer[] {
  const owing = nets
    .filter(({ net }) => net < 0)
    .map(({ memberId, net }) => ({ memberId, left: -net }));
  const owed = nets
    .filter(({ net }) => net > 0)
    .map(({ memberId, net }) => ({ memberId, left: net }));
  const transfers: Transfer[] = [];
  for (;;) {
    const from = largest(owing);
    const to = largest(owed);
    if (!from || !to) return transfers;
    const amount = Math.min(from.left, to.left);
    from.left -= amount;
    to.left -= amount;
    transfers.push({ from: from.memberId, to: to.memberId, amount });
  }
}

/** The first of the largest, so the same balances always give the same payments. */
function largest<T extends { left: number }>(people: T[]): T | undefined {
  let found: T | undefined;
  for (const person of people)
    if (person.left > 0 && (!found || person.left > found.left)) found = person;
  return found;
}

/** Where the bubble sits in the vial, in percent: 50 is even, right is owed, left is owing. */
export function bubbleAt(net: number, furthest: number): number {
  return furthest === 0 ? 50 : 50 + (net / furthest) * 38;
}

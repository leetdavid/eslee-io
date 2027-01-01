type Named = { name: string; isYou: boolean };

/** "You" for yourself at the start of a sentence, and everybody else's name. */
export const nameOf = (person: Named) => (person.isYou ? "You" : person.name);
/** The same inside a sentence. */
export const nameIn = (person: Named) => (person.isYou ? "you" : person.name);

export function paysText(from: Named, to: Named): string {
  return `${nameOf(from)} ${from.isYou ? "pay" : "pays"} ${nameIn(to)}`;
}

export function paidText(from: Named, to: Named): string {
  return `${nameOf(from)} paid ${nameIn(to)}`;
}

/** "a", "a and b", "a, b and c" */
export function listOf(items: string[]): string {
  return items.length < 2
    ? (items[0] ?? "")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

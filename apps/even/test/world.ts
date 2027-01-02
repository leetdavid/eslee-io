import { randomUUID } from "node:crypto";
import { user } from "@eslee/db/auth-schema";
import type { EntryInput } from "@/lib/entry-input";
import { type Database, openPglite } from "@/server/database";
import type { Bytes, PhotoStore } from "@/server/photo-store";
import { createCaller } from "@/server/router";

/** Files of photos kept in memory. `files` is what is in it. */
function memoryStore(): PhotoStore & { files: Map<string, Bytes> } {
  const files = new Map<string, Bytes>();
  return {
    files,
    async put(name, bytes) {
      files.set(name, bytes);
    },
    get: async (name) => files.get(name) ?? null,
    async delete(name) {
      files.delete(name);
    },
  };
}

/** An empty database with people who have accounts, for tests. */
export async function openWorld() {
  const db: Database = await openPglite();
  const store = memoryStore();
  return {
    db,
    /** Where the files of photos are in tests. */
    store,
    /** Signs somebody up and returns the API as they see it. */
    async account(name: string) {
      const id = randomUUID();
      const email = `${name.toLowerCase()}-${id}@example.com`;
      await db.insert(user).values({ id, name, email });
      return { id, name, api: createCaller({ db, user: { id, name, email }, store }) };
    },
    stranger: createCaller({ db, user: null, store }),
  };
}

export type World = Awaited<ReturnType<typeof openWorld>>;
export type Account = Awaited<ReturnType<World["account"]>>;

/** A group with its owner and some people added by name. Ids are by name. */
export async function makeGroup(owner: Account, names: string[] = [], currency = "HKD") {
  const { id: groupId } = await owner.api.group.create({ name: "Trip", currency, people: names });
  const { people, inviteToken } = await owner.api.people.list({ groupId });
  const ids = Object.fromEntries(people.map((person) => [person.name, person.id]));
  const idOf = (name: string) => {
    const id = ids[name];
    if (!id) throw new Error(`${name} is not in the group`);
    return id;
  };
  return { groupId, inviteToken, idOf };
}

export function expense(
  over: Partial<Extract<EntryInput, { kind: "expense" }>> &
    Pick<Extract<EntryInput, { kind: "expense" }>, "amount" | "payers" | "split">,
): EntryInput {
  return {
    kind: "expense",
    title: "Dinner",
    currency: "HKD",
    date: "2026-12-14",
    category: "food",
    note: "",
    photos: [],
    ...over,
  };
}

/** The balances of a group in one currency, by name. */
export async function balances(account: Account, groupId: string, currency = "HKD") {
  const group = await account.api.group.read({ groupId, count: 50 });
  const settlement = group.settlements.find((one) => one.currency === currency);
  const name = (id: string) => group.people.find((person) => person.id === id)?.name ?? id;
  return (settlement?.transfers ?? []).map(
    ({ from, to, amount }) => `${name(from)} pays ${name(to)} ${amount}`,
  );
}

export const newId = () => randomUUID();

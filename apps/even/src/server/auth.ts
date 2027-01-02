import "server-only";

import { authOptions, esleeSignIn } from "@eslee/auth";
import { betterAuth } from "better-auth";
import { MAX_NAME } from "@/lib/entry-input";
import { type Database, getDatabase } from "@/server/database";

export function createAuth(db: Database) {
  const shared = authOptions(db);
  return betterAuth({
    ...shared,
    plugins: [esleeSignIn("even")],
    onAPIError: { errorURL: "/sign-in/failed" },
    // Even has no screen for this. It changes a name itself, in the groups as well.
    disabledPaths: ["/update-user"],
    databaseHooks: {
      ...shared.databaseHooks,
      user: {
        create: {
          before: async (created) => ({ data: { ...created, name: nameFor(created) } }),
        },
      },
    },
  });
}

/** A name fit to show in a group, because nobody checked the one they come with. */
const nameFor = ({ name, email }: { name: string; email: string }) =>
  Array.from(name.trim() || email.replace(/@.*/, ""))
    .slice(0, MAX_NAME)
    .join("");

export type Auth = ReturnType<typeof createAuth>;

const shared = globalThis as typeof globalThis & { evenAuth?: Promise<Auth> };

export function getAuth(): Promise<Auth> {
  shared.evenAuth ??= getDatabase().then(createAuth);
  return shared.evenAuth;
}

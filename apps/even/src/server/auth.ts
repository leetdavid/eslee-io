import "server-only";

import { account, session, user, verification } from "@eslee/db/auth-schema";
import { EvenRateLimit } from "@eslee/db/even";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq, sql } from "drizzle-orm";
import { MAX_NAME } from "@/lib/entry-input";
import { type Database, getDatabase } from "@/server/database";

/** How long sign-in tries are counted together, in seconds. */
const WINDOW = 300;

async function createAuth(db: Database) {
  // The shared settings read their environment on import, which a build does not have.
  const { authOptions } = await import("@eslee/auth/options");
  return betterAuth({
    ...authOptions,
    socialProviders: { google: authOptions.socialProviders.google },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    // Counted per address, and friends on one wifi share an address.
    rateLimit: {
      enabled: true,
      window: WINDOW,
      max: 300,
      customRules: {
        "/sign-in/email": { window: WINDOW, max: 20 },
        "/sign-up/email": { window: WINDOW, max: 20 },
        "/sign-in/social": { window: WINDOW, max: 100 },
      },
      customStorage: { get: (key) => countRequest(db, key), set: async () => {} },
    },
    advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] } },
    // Even has no screen for these. It changes a name itself, in the groups as well.
    disabledPaths: ["/update-user", "/change-password"],
    databaseHooks: {
      user: {
        create: {
          before: async (created) => ({ data: { ...created, name: nameFor(created) } }),
        },
      },
      account: {
        create: {
          before: async (created) => {
            if (created.providerId !== "credential") await dropUnprovenPassword(db, created.userId);
          },
        },
      },
    },
  });
}

/**
 * Counts a request and returns how many came before it in the same five minutes. Better
 * Auth's own storage reads the number and writes it back later, so requests that arrive
 * together all read the same one and none of them is stopped.
 */
async function countRequest(db: Database, key: string) {
  const now = Date.now();
  const isOver = sql`${EvenRateLimit.startedAt} <= ${now - WINDOW * 1000}`;
  const [row] = await db
    .insert(EvenRateLimit)
    .values({ key, count: 1, startedAt: now })
    .onConflictDoUpdate({
      target: EvenRateLimit.key,
      set: {
        count: sql`case when ${isOver} then 1 else ${EvenRateLimit.count} + 1 end`,
        startedAt: sql`case when ${isOver} then ${now} else ${EvenRateLimit.startedAt} end`,
      },
    })
    .returning();
  return row && { key, count: row.count - 1, lastRequest: row.startedAt };
}

/** A name fit to show in a group, because Google and direct calls follow no form. */
const nameFor = ({ name, email }: { name: string; email: string }) =>
  Array.from(name.trim() || email.replace(/@.*/, ""))
    .slice(0, MAX_NAME)
    .join("");

/**
 * Anyone can sign up with a password under somebody else's address, because Even sends
 * no email to check it. Google does prove the address. So when a Google sign-in reaches
 * an account whose address was never proven, the old password and its sessions stop
 * working, and only the address's owner is left with access.
 */
async function dropUnprovenPassword(db: Database, userId: string) {
  const [owner] = await db
    .select({ emailVerified: user.emailVerified })
    .from(user)
    .where(eq(user.id, userId));
  if (!owner || owner.emailVerified) return;
  await db
    .delete(account)
    .where(and(eq(account.userId, userId), eq(account.providerId, "credential")));
  await db.delete(session).where(eq(session.userId, userId));
}

export type Auth = Awaited<ReturnType<typeof createAuth>>;

const shared = globalThis as typeof globalThis & { evenAuth?: Promise<Auth> };

export function getAuth(): Promise<Auth> {
  shared.evenAuth ??= getDatabase().then(createAuth);
  return shared.evenAuth;
}

export { createAuth };

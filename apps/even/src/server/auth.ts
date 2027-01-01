import "server-only";

import { account, session, user, verification } from "@eslee/db/auth-schema";
import { EvenRateLimit } from "@eslee/db/even";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { and, eq } from "drizzle-orm";
import { type Database, getDatabase } from "@/server/database";

async function createAuth(db: Database) {
  // The shared settings read their environment on import, which a build does not have.
  const { authOptions } = await import("@eslee/auth/options");
  return betterAuth({
    ...authOptions,
    socialProviders: { google: authOptions.socialProviders.google },
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification, rateLimit: EvenRateLimit },
    }),
    rateLimit: {
      enabled: true,
      storage: "database",
      // Counted per address, and friends on one wifi share an address.
      customRules: {
        "/sign-in/email": { window: 300, max: 20 },
        "/sign-up/email": { window: 300, max: 20 },
        "/sign-in/social": { window: 60, max: 30 },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] } },
    databaseHooks: {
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

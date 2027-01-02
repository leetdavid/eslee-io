import { account, session, user } from "@eslee/db/auth-schema";
import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/**
 * Anyone can sign up with a password under somebody else's address, because no app here
 * sends an email to check it. Google and GitHub do prove the address. So when a sign-in with
 * one of them reaches an account whose address was never proven, the old password and its
 * sessions stop working, and only the address's owner is left with access.
 *
 * Call it before an account row is created.
 */
export async function dropUnprovenPassword<T extends PgQueryResultHKT>(
  db: PgDatabase<T, Record<string, unknown>>,
  { providerId, userId }: { providerId: string; userId: string },
) {
  if (providerId === "credential") return;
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

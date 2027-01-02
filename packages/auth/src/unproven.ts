import { account, session, user } from "@eslee/db/auth-schema";
import { and, eq } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

/**
 * Before auth.eslee.io, anyone could sign up with a password under somebody else's address. So
 * when a sign-in reaches a person whose address was never proven, every older way in stops
 * working, and only the owner of the address is left with access.
 *
 * Call it before an account row is created: that only happens after the address was proven.
 */
export async function dropUnproven<T extends PgQueryResultHKT>(
  db: PgDatabase<T, Record<string, unknown>>,
  userId: string,
) {
  const [unproven] = await db
    .select({ id: user.id })
    .from(user)
    .where(and(eq(user.id, userId), eq(user.emailVerified, false)));
  if (!unproven) return;
  await db.delete(account).where(eq(account.userId, userId));
  await db.delete(session).where(eq(session.userId, userId));
}

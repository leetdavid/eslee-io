import "server-only";

import { rateLimit } from "@eslee/db/auth-server";
import { lt, sql } from "drizzle-orm";
import { isLocal } from "@/lib/apps";
import type { Database } from "@/server/database";

const DAY = 24 * 60 * 60 * 1000;

/**
 * Counts an email with a code, and says why it is one too many. All counts start again at
 * midnight UTC.
 *
 * One visitor cannot use up the codes of somebody else's address, or those of everybody.
 */
export async function whyNoCode(db: Database, email: string, visitor: string) {
  if (isLocal()) return;
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  await db.delete(rateLimit).where(lt(rateLimit.lastRequest, now - DAY));
  const limits = [
    { of: `pair|${visitor}|${email}`, max: 10, reason: "NO_MORE_CODES" },
    { of: `visitor|${visitor}`, max: 30, reason: "NO_MORE_EMAILS" },
    { of: `address|${email}`, max: 40, reason: "NO_MORE_EMAILS" },
    // Resend sends 100 emails a day on its free plan.
    { of: "all", max: 90, reason: "NO_MORE_EMAILS" },
  ];
  for (const { of, max, reason } of limits) {
    const key = `code|${day}|${of}`;
    const [row] = await db
      .insert(rateLimit)
      .values({ id: key, key, count: 1, lastRequest: now })
      .onConflictDoUpdate({ target: rateLimit.key, set: { count: sql`${rateLimit.count} + 1` } })
      .returning({ count: rateLimit.count });
    if ((row?.count ?? 0) > max) return reason;
  }
}

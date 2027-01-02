import "server-only";

import { codeCount } from "@eslee/db/auth-server";
import { lt, sql } from "drizzle-orm";
import { isLocal } from "@/lib/apps";
import type { Database } from "@/server/database";

/**
 * Counts a request for a code, and says whether it is one too many for today (UTC).
 *
 * Call it before the code exists: a code that is made can be guessed at, also when its email
 * never goes out. One visitor cannot use up the codes of somebody else's address, or those of
 * everybody.
 */
export async function isOverLimit(db: Database, email: string, visitor: string) {
  if (isLocal()) return false;
  const day = new Date().toISOString().slice(0, 10);
  await db.delete(codeCount).where(lt(codeCount.day, day));
  const limits = [
    { of: `visitor|${visitor}`, max: 30 },
    { of: `visitor and address|${visitor}|${email}`, max: 10 },
    { of: `address|${email}`, max: 40 },
    // Resend sends 100 emails a day on its free plan.
    { of: "everybody", max: 90 },
  ];
  for (const { of, max } of limits) {
    const [row] = await db
      .insert(codeCount)
      .values({ day, of, count: 1 })
      .onConflictDoUpdate({
        target: [codeCount.day, codeCount.of],
        set: { count: sql`${codeCount.count} + 1` },
      })
      .returning({ count: codeCount.count });
    if (!row || row.count > max) return true;
  }
  return false;
}

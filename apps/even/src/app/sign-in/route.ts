import { startSignIn } from "@eslee/auth";
import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { safeNext } from "@/lib/next-path";
import { getAuth } from "@/server/auth";
import { userFrom } from "@/server/session";

/** There is no sign-in page here: people go straight to the one at auth.eslee.io. */
export async function GET(request: NextRequest) {
  const next = safeNext(request.nextUrl.searchParams.get("next") ?? undefined);
  if (await userFrom(request.headers)) redirect(next);
  const failed = `/sign-in/failed?${new URLSearchParams({ next })}`;
  return startSignIn(await getAuth(), { next, failed });
}

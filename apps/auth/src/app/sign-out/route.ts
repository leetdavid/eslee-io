import { type NextRequest, NextResponse } from "next/server";
import { findApp } from "@/lib/apps";
import { getAuth } from "@/server/auth";

/**
 * Ends the session here after an app has ended its own, and sends the person back to that app.
 * Without this, its sign-in button would let the next person at the same computer straight in.
 *
 * Only an app of ours can sign somebody out this way. From anywhere else, people land on their
 * account page, which has the button for it.
 */
export async function GET(request: NextRequest) {
  const from = request.headers.get("sec-fetch-site");
  if (from !== "same-site" && from !== "same-origin")
    return NextResponse.redirect(new URL("/", process.env.BETTER_AUTH_URL));
  const cookies = await endSession(request.headers).catch(console.error);
  if (!cookies)
    return NextResponse.redirect(new URL("/problem?down=sign-out", process.env.BETTER_AUTH_URL));
  const app = findApp(request.nextUrl.searchParams.get("app"));
  const answer = NextResponse.redirect(app?.url ?? new URL("/", process.env.BETTER_AUTH_URL));
  for (const cookie of cookies) answer.headers.append("set-cookie", cookie);
  return answer;
}

async function endSession(headers: Headers) {
  const auth = await getAuth();
  return (await auth.api.signOut({ headers, returnHeaders: true })).headers.getSetCookie();
}

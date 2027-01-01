import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

/**
 * Sends people who are signed in from the front page to their groups, and everyone else from
 * the app to the sign-in page. This only looks for a cookie, which anybody can make up: pages
 * and procedures check the session itself.
 */
export function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const hasCookie = getSessionCookie(request) !== null;
  if (pathname === "/")
    return hasCookie ? NextResponse.redirect(new URL("/app", request.url)) : NextResponse.next();
  if (hasCookie) return NextResponse.next();
  const signIn = new URL("/sign-in", request.url);
  signIn.searchParams.set("next", pathname + search);
  return NextResponse.redirect(signIn);
}

export const config = { matcher: ["/", "/app/:path*"] };

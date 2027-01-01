import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { getAuth } from "@/server/auth";

export type SessionUser = { id: string; name: string; email: string };

export async function userFrom(requestHeaders: Headers): Promise<SessionUser | null> {
  const auth = await getAuth();
  const session = await auth.api.getSession({ headers: requestHeaders });
  return session
    ? { id: session.user.id, name: session.user.name, email: session.user.email }
    : null;
}

/** The signed-in person, looked up once per request. */
export const currentUser = cache(async () => userFrom(await headers()));

/** Sends people who are not signed in to the sign-in page, and back here after it. */
export async function requireUser(path: string): Promise<SessionUser> {
  const user = await currentUser();
  if (!user) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  return user;
}

import { createAuthClient } from "better-auth/react";
import { AUTH_SITE } from "./site";

export const authClient = createAuthClient();

/**
 * Ends the session in this app, and then the one at auth.eslee.io, which sends people back to
 * the front page of the app. With only the first, one press on "Sign in" opens the app again.
 */
export async function signOut(app: string) {
  await authClient.signOut().catch(() => null);
  window.location.assign(`${AUTH_SITE}/sign-out?app=${app}`);
}

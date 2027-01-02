import { account, session, user, verification } from "@eslee/db/auth-schema";
import type { BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth } from "better-auth/plugins";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { AUTH_SITE } from "./site";
import { dropUnproven } from "./unproven";

type Database<T extends PgQueryResultHKT> = PgDatabase<T, Record<string, unknown>>;

/** What every app has in common. An app adds its database, and the way people sign in. */
export const authOptions = <T extends PgQueryResultHKT>(db: Database<T>) =>
  ({
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { user, session, account, verification },
    }),
    account: {
      accountLinking: { requireLocalEmailVerified: false },
      // Anybody can start a sign-in, so that must not write to the database.
      storeStateStrategy: "cookie",
    },
    databaseHooks: {
      account: { create: { before: ({ userId }) => dropUnproven(db, userId) } },
    },
    // An app has no password or code to guess. auth.eslee.io has limits of its own.
    rateLimit: { enabled: false },
  }) satisfies BetterAuthOptions;

/** Signs people in at auth.eslee.io. `app` is the id in the list of `apps/auth/src/lib/apps.ts`. */
export const esleeSignIn = (app: string) =>
  genericOAuth({
    config: [
      {
        providerId: "eslee",
        clientId: app,
        // The apps have no secret. PKCE and the address in that list protect the sign-in.
        tokenEndpointAuth: { method: "none" },
        authorizationUrl: `${AUTH_SITE}/api/auth/oauth2/authorize`,
        tokenUrl: `${AUTH_SITE}/api/auth/oauth2/token`,
        userInfoUrl: `${AUTH_SITE}/api/auth/oauth2/userinfo`,
        accountSubject: ({ profile }) => profile.sub ?? "",
        scopes: ["openid", "profile", "email"],
      },
    ],
  });

/**
 * Answers a visit with the way to auth.eslee.io, and back to the page `next` after it.
 * When that does not work out, people land on the page `failed`.
 */
export async function startSignIn(
  auth: { handler: (request: Request) => Promise<Response> },
  { next, failed }: { next: string; failed: string },
) {
  const site = process.env.BETTER_AUTH_URL ?? "";
  const answer = await auth.handler(
    new Request(new URL("/api/auth/sign-in/social", site), {
      method: "POST",
      headers: { "content-type": "application/json", origin: site },
      body: JSON.stringify({ provider: "eslee", callbackURL: next, errorCallbackURL: failed }),
    }),
  );
  const { url } = (await answer.json()) as { url?: string };
  const headers = new Headers({ location: url ?? failed });
  for (const cookie of answer.headers.getSetCookie()) headers.append("set-cookie", cookie);
  return new Response(null, { status: 302, headers });
}

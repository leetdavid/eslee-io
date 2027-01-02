import "server-only";

import { oauthProvider } from "@better-auth/oauth-provider";
import * as schema from "@eslee/db/auth-server";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { emailOTP, jwt } from "better-auth/plugins";
import { findApp, getApps, isLocal } from "@/lib/apps";
import { whyNoCode } from "@/server/code-limits";
import { type Database, getDatabase } from "@/server/database";
import { CODE_LIFETIME, canSendCodes, sendCode } from "@/server/email";

const MINUTE = 60;
/** The header in which Vercel gives the address of the visitor. */
const VISITOR = "x-vercel-forwarded-for";
const SCOPES = ["openid", "profile", "email"];

/**
 * Requests for a code that did not end in an email, and why. Better Auth only writes such a
 * problem to its log and answers that all is well.
 */
const notSent = new WeakMap<Request, string>();

export async function createAuth(db: Database) {
  await saveApps(db);
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  return betterAuth({
    appName: "eslee.io",
    database: drizzleAdapter(db, { provider: "pg", schema }),
    socialProviders:
      GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
        ? {
            google: {
              clientId: GOOGLE_CLIENT_ID,
              clientSecret: GOOGLE_CLIENT_SECRET,
              // Else a token that Google gave to anything else with this client opens an account.
              disableIdTokenSignIn: true,
            },
          }
        : {},
    user: {
      deleteUser: { enabled: true },
      // The apps trust every address from here, so one that nobody proved does not get in.
      validateUserInfo: ({ user }) =>
        user.emailVerified ? undefined : { error: "email_not_verified" },
    },
    // Without a password there is nothing to ask again before somebody deletes their account.
    session: { freshAge: 0 },
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, name: nameFor(user) } }) } },
    },
    hooks: {
      after: createAuthMiddleware(async ({ request }) => {
        const code = request && notSent.get(request);
        if (code) throw new APIError("FAILED_DEPENDENCY", { code });
      }),
    },
    // Counted per visitor, and friends on one wifi look like one visitor. A count starts again
    // after a window without any request. Codes have limits of their own.
    rateLimit: {
      enabled: !isLocal(),
      storage: "database",
      customRules: {
        "/email-otp/send-verification-otp": { window: MINUTE, max: 10 },
        "/sign-in/email-otp": { window: 5 * MINUTE, max: 30 },
        "/sign-in/social": { window: MINUTE, max: 30 },
        "/oauth2/authorize": { window: MINUTE, max: 100 },
        // The servers of the apps call these two for everybody who signs in there.
        "/oauth2/token": { window: MINUTE, max: 300 },
        "/oauth2/userinfo": { window: MINUTE, max: 300 },
      },
    },
    advanced: {
      ipAddress: { ipAddressHeaders: [VISITOR] },
      // The default, but without this line a test runs with the check off.
      disableOriginCheck: false,
    },
    onAPIError: { errorURL: "/problem" },
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      oauthProvider({
        loginPage: "/sign-in",
        // Every app here is ours, so nobody is asked for consent.
        consentPage: "/problem",
        scopes: SCOPES,
        grantTypes: ["authorization_code"],
        cachedTrustedClients: new Set(getApps().map((app) => app.id)),
        // An app that is no longer in the list may still have its row in the database.
        validateRedirectUri: (uri, _, isItsOwn) =>
          isItsOwn && getApps().some((app) => app.redirectUri === uri),
      }),
      ...(canSendCodes()
        ? [
            emailOTP({
              expiresIn: CODE_LIFETIME,
              // A second request sends the same code, so it does not matter which email is opened,
              // and asking again does not give more tries at guessing.
              resendStrategy: "reuse",
              storeOTP: "encrypted",
              async sendVerificationOTP({ email, otp, type }, context) {
                const request = context?.request;
                if (!request || type !== "sign-in") return;
                const { headers } = request;
                const page = URL.parse(headers.get("referer") ?? "");
                const app = findApp(page?.searchParams.get("client_id"))?.name;
                notSent.set(request, "EMAIL_NOT_SENT");
                const reason = await whyNoCode(db, email, headers.get(VISITOR) ?? "");
                if (reason) return void notSent.set(request, reason);
                await sendCode(email, otp, app);
                notSent.delete(request);
              },
            }),
          ]
        : []),
    ],
  });
}

/**
 * Writes the apps to the table the OAuth provider reads. They have no secret: PKCE ties a code to
 * the browser that asked for it, and a code only ever goes to the app's own address.
 */
async function saveApps(db: Database) {
  for (const { id, name, url, redirectUri } of getApps()) {
    const app = {
      name,
      uri: url,
      redirectUris: [redirectUri],
      tokenEndpointAuthMethod: "none",
      // Only this type may come back to http://localhost.
      applicationType: isLocal() ? "native" : "web",
      grantTypes: ["authorization_code"],
      responseTypes: ["code"],
      scopes: SCOPES,
      requirePKCE: true,
      skipConsent: true,
    };
    await db
      .insert(schema.oauthClient)
      .values({ id, clientId: id, ...app })
      .onConflictDoUpdate({ target: schema.oauthClient.clientId, set: app });
  }
}

/** Somebody who signs in with a code gives no name, so they get the one in their address. */
const nameFor = ({ name, email }: { name: string; email: string }) =>
  name.trim() || email.replace(/@.*/, "");

export type Auth = Awaited<ReturnType<typeof createAuth>>;

const shared = globalThis as typeof globalThis & { authServer?: Promise<Auth> };

export function getAuth(): Promise<Auth> {
  shared.authServer ??= getDatabase()
    .then(createAuth)
    .catch((problem) => {
      // The next request tries again, so a database that was away for a moment does no more harm.
      shared.authServer = undefined;
      throw problem;
    });
  return shared.authServer;
}

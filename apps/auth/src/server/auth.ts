import "server-only";

import { oauthProvider } from "@better-auth/oauth-provider";
import * as schema from "@eslee/db/auth-server";
import { APIError, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { createAuthMiddleware } from "better-auth/api";
import { emailOTP, jwt } from "better-auth/plugins";
import { sql } from "drizzle-orm";
import { findApp, getApps, isLocal } from "@/lib/apps";
import { type Database, getDatabase } from "@/server/database";
import { CODE_LIFETIME, canSendCodes, sendCode } from "@/server/email";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
/** How many codes one address gets in an hour, whoever asks for them. */
const CODES_PER_HOUR = 5;
const SEND_CODE = "/email-otp/send-verification-otp";

export async function createAuth(db: Database) {
  await saveApps(db);
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  return betterAuth({
    appName: "eslee.io",
    database: drizzleAdapter(db, { provider: "pg", schema }),
    socialProviders:
      GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
        ? { google: { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET } }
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
      before: createAuthMiddleware(async (context) => {
        if (context.path !== SEND_CODE) return;
        if (await isOverLimit(db, String(context.body?.email).trim().toLowerCase()))
          throw new APIError("TOO_MANY_REQUESTS");
      }),
    },
    // Counted per visitor, and friends on one wifi look like one visitor.
    rateLimit: {
      enabled: !isLocal(),
      storage: "database",
      customRules: {
        [SEND_CODE]: { window: HOUR, max: 20 },
        "/sign-in/email-otp": { window: 5 * MINUTE, max: 30 },
        "/sign-in/social": { window: MINUTE, max: 30 },
        "/oauth2/authorize": { window: MINUTE, max: 100 },
        // The servers of the apps call these two for everybody who signs in there.
        "/oauth2/token": { window: MINUTE, max: 300 },
        "/oauth2/userinfo": { window: MINUTE, max: 300 },
      },
    },
    advanced: { ipAddress: { ipAddressHeaders: ["x-vercel-forwarded-for"] } },
    onAPIError: { errorURL: "/problem" },
    // No page or app uses these.
    disabledPaths: [
      "/token",
      "/update-user",
      "/email-otp/check-verification-otp",
      "/email-otp/verify-email",
      "/email-otp/request-password-reset",
      "/forget-password/email-otp",
      "/email-otp/reset-password",
    ],
    plugins: [
      jwt({ disableSettingJwtHeader: true }),
      oauthProvider({
        loginPage: "/sign-in",
        // Every app here is ours, so nobody is asked for consent.
        consentPage: "/problem",
        scopes: ["openid", "profile", "email"],
        grantTypes: ["authorization_code"],
        cachedTrustedClients: new Set(getApps().map((app) => app.id)),
        clientPrivileges: () => false,
        // The list in the code decides, also for an app whose row is still in the database.
        validateRedirectUri: (uri) => getApps().some((app) => app.redirectUri === uri),
      }),
      ...(canSendCodes()
        ? [
            emailOTP({
              expiresIn: CODE_LIFETIME,
              // A second request sends the same code, so it does not matter which email is opened,
              // and asking again does not give more tries at guessing.
              resendStrategy: "reuse",
              storeOTP: "encrypted",
              async sendVerificationOTP({ email, otp }, context) {
                const page = URL.parse(context?.headers?.get("referer") ?? "");
                await sendCode(email, otp, findApp(page?.searchParams.get("client_id"))?.name);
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
  await db
    .insert(schema.oauthClient)
    .values(
      getApps().map((app) => ({
        id: app.id,
        clientId: app.id,
        name: app.name,
        uri: app.url,
        redirectUris: [app.redirectUri],
        tokenEndpointAuthMethod: "none",
        // Only this type may come back to http://localhost.
        applicationType: isLocal() ? "native" : "web",
        grantTypes: ["authorization_code"],
        responseTypes: ["code"],
        scopes: ["openid", "profile", "email"],
        requirePKCE: true,
        skipConsent: true,
      })),
    )
    .onConflictDoUpdate({
      target: schema.oauthClient.clientId,
      set: {
        name: sql`excluded.name`,
        uri: sql`excluded.uri`,
        redirectUris: sql`excluded.redirect_uris`,
        applicationType: sql`excluded.application_type`,
      },
    });
}

/** Counts a request for a code, and says whether this address has had enough of them. */
async function isOverLimit(db: Database, email: string) {
  const { rateLimit } = schema;
  const key = `code|${email.slice(0, 320)}`;
  const now = Date.now();
  const isNewHour = sql`${rateLimit.lastRequest} <= ${now - HOUR * 1000}`;
  const [row] = await db
    .insert(rateLimit)
    .values({ id: key, key, count: 1, lastRequest: now })
    .onConflictDoUpdate({
      target: rateLimit.key,
      set: {
        count: sql`case when ${isNewHour} then 1 else ${rateLimit.count} + 1 end`,
        // The start of the hour, not the last request: asking again does not make it longer.
        lastRequest: sql`case when ${isNewHour} then ${now} else ${rateLimit.lastRequest} end`,
      },
    })
    .returning({ count: rateLimit.count });
  return (row?.count ?? 0) > CODES_PER_HOUR;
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

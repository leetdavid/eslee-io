import { createHash, randomBytes } from "node:crypto";
import { codeCount, rateLimit, session, user, verification } from "@eslee/db/auth-server";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { GET, POST } from "@/app/api/auth/[...all]/route";
import { GET as signOut } from "@/app/sign-out/route";
import { type Auth, createAuth } from "./auth";
import { isOverLimit } from "./code-limits";
import { type Database, openPglite } from "./database";

const SITE = "https://auth.eslee.io";
const EVEN = "https://even.eslee.io/api/auth/callback/eslee";
const SEND_CODE = "/api/auth/email-otp/send-verification-otp";

let db: Database;
let auth: Auth;
let emails: { to: string[]; subject: string; text: string }[];
let google: Record<string, unknown>;

beforeAll(async () => {
  db = await openPglite();
  auth = await createAuth(db);
  (globalThis as { authServer?: Promise<Auth> }).authServer = Promise.resolve(auth);
});

beforeEach(async () => {
  // Sessions, accounts and tokens go with their person.
  for (const table of [user, verification, rateLimit, codeCount]) await db.delete(table);
  emails = [];
  google = { sub: "google-1", email: "theo@example.com", email_verified: true, name: "Theo" };
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    if (String(url).startsWith("https://api.resend.com/")) {
      emails.push(JSON.parse(String(init?.body)));
      return Response.json({ id: "email" });
    }
    if (String(url).startsWith("https://oauth2.googleapis.com/")) {
      const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
      return Response.json({
        access_token: "access",
        id_token: `${part({ alg: "RS256" })}.${part(google)}.signature`,
      });
    }
    throw new Error(`Nothing may call ${url}`);
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** A browser: it keeps its cookies, and shows where an answer sends it. */
function open() {
  const cookies = new Map<string, string>();
  return async (path: string, body?: object, headers: Record<string, string> = {}) => {
    const answer = await (body ? POST : GET)(
      new Request(new URL(path, SITE), {
        method: body ? "POST" : "GET",
        ...(body && { body: JSON.stringify(body) }),
        headers: {
          origin: SITE,
          cookie: [...cookies].map((cookie) => cookie.join("=")).join("; "),
          ...(body ? { "content-type": "application/json" } : { "sec-fetch-mode": "navigate" }),
          ...headers,
        },
      }),
    );
    for (const cookie of answer.headers.getSetCookie()) {
      const [name = "", value = ""] = (cookie.split(";")[0] ?? "").split(/=(.*)/s);
      if (value) cookies.set(name, value);
      else cookies.delete(name);
    }
    const text = await answer.text();
    const data = text.startsWith("{") ? JSON.parse(text) : null;
    return { status: answer.status, data, location: answer.headers.get("location") };
  };
}

type Browser = ReturnType<typeof open>;

const verifier = randomBytes(32).toString("base64url");
const challenge = createHash("sha256").update(verifier).digest("base64url");

const authorize = (changes: Record<string, string> = {}) =>
  `/api/auth/oauth2/authorize?${new URLSearchParams({
    client_id: "even",
    redirect_uri: EVEN,
    response_type: "code",
    scope: "openid profile email",
    state: "even-state",
    code_challenge: challenge,
    code_challenge_method: "S256",
    ...changes,
  })}`;

/** Goes from an app to the sign-in page, and returns the app's signed request. */
async function startAt(browser: Browser) {
  const { location } = await browser(authorize());
  const page = new URL(location ?? "", SITE);
  expect(page.pathname).toBe("/sign-in");
  expect(page.searchParams.get("client_id")).toBe("even");
  return page.search.slice(1);
}

const askForCode = (browser: Browser, email: string, oauth_query = "") =>
  browser(
    SEND_CODE,
    { email, type: "sign-in", oauth_query },
    { referer: `${SITE}/sign-in?${oauth_query}` },
  );

const enterCode = (browser: Browser, email: string, otp: string, oauth_query?: string) =>
  browser("/api/auth/sign-in/email-otp", { email, otp, oauth_query });

const lastCode = () => emails.at(-1)?.subject.slice(0, 6) ?? "";

async function signIn(browser: Browser, email: string) {
  await askForCode(browser, email);
  expect((await enterCode(browser, email, lastCode())).status).toBe(200);
}

/** What the server of an app does with the code it gets. */
async function redeem(back: string, code_verifier = verifier) {
  const answer = await auth.handler(
    new Request(`${SITE}/api/auth/oauth2/token`, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: "even",
        code: new URL(back).searchParams.get("code") ?? "",
        redirect_uri: EVEN,
        code_verifier,
      }),
    }),
  );
  return { status: answer.status, tokens: await answer.json() };
}

test("a person signs in to an app with a code from their email", async () => {
  const browser = open();
  const request = await startAt(browser);
  expect((await askForCode(browser, "Theo@Example.com", request)).status).toBe(200);
  expect(emails[0]).toMatchObject({ to: ["theo@example.com"] });
  expect(emails[0]?.text).toContain("sign in to Even");

  const { data } = await enterCode(browser, "theo@example.com", lastCode(), request);
  const back = new URL(data.url);
  expect(back.origin + back.pathname).toBe(EVEN);
  expect(back.searchParams.get("state")).toBe("even-state");

  const { tokens } = await redeem(data.url);
  const answer = await auth.handler(
    new Request(`${SITE}/api/auth/oauth2/userinfo`, {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    }),
  );
  const [person] = await db.select().from(user);
  expect(await answer.json()).toMatchObject({
    sub: person?.id,
    email: "theo@example.com",
    email_verified: true,
    name: "theo",
  });
});

test("a person signs in to an app with Google", async () => {
  const browser = open();
  const request = await startAt(browser);
  const { data } = await browser("/api/auth/sign-in/social", {
    provider: "google",
    callbackURL: "/",
    oauth_query: request,
  });
  const state = new URL(data.url).searchParams.get("state");
  const { location } = await browser(`/api/auth/callback/google?code=google&state=${state}`);
  expect(location).toContain(`${EVEN}?`);
  expect((await redeem(location ?? "")).status).toBe(200);
});

test("Google does not get in with an address that it has not verified", async () => {
  google.email_verified = false;
  const browser = open();
  const { data } = await browser("/api/auth/sign-in/social", {
    provider: "google",
    callbackURL: "/",
    errorCallbackURL: "/sign-in?client_id=even",
  });
  const state = new URL(data.url).searchParams.get("state");
  const { location } = await browser(`/api/auth/callback/google?code=google&state=${state}`);
  expect(location).toContain("/sign-in?client_id=even&error=");
  expect(await db.select().from(user)).toEqual([]);
});

test("Google and a code for the same address lead to one account", async () => {
  await signIn(open(), "theo@example.com");
  const browser = open();
  const { data } = await browser("/api/auth/sign-in/social", {
    provider: "google",
    callbackURL: "/",
  });
  const state = new URL(data.url).searchParams.get("state");
  const { location } = await browser(`/api/auth/callback/google?code=google&state=${state}`);
  expect(location).toBe("/");
  expect(await db.select().from(user)).toHaveLength(1);
});

test("an app that uses @eslee/auth gets a person from here", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  // From here on, this is the server of Yomi. It reaches this one over the network.
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("BETTER_AUTH_URL", "https://yomi.eslee.io");
  vi.stubGlobal("fetch", (url: URL, init: RequestInit) => auth.handler(new Request(url, init)));
  const { esleeSignIn, startSignIn } = await import("@eslee/auth");
  const tables = { user: [], session: [], account: [], verification: [] };
  const yomi = betterAuth({ database: memoryAdapter(tables), plugins: [esleeSignIn("yomi")] });

  const away = await startSignIn(yomi, { next: "/clips", failed: "/login?failed" });
  const { location } = await browser(away.headers.get("location") ?? "");
  const back = await yomi.handler(
    new Request(location ?? "", { headers: { cookie: away.headers.getSetCookie().join("; ") } }),
  );
  expect(back.headers.get("location")).toBe("/clips");
  const [person] = await db.select().from(user);
  expect(tables).toMatchObject({
    user: [{ email: "theo@example.com", emailVerified: true, name: "theo" }],
    account: [{ providerId: "eslee", accountId: person?.id }],
    session: [{}],
  });
});

test("a signed-in person goes straight back to the app", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  const { location } = await browser(authorize());
  expect(location).toContain(`${EVEN}?`);
});

test("a code for an app works once, and only with the secret of the browser that asked", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  const first = (await browser(authorize())).location ?? "";
  expect((await redeem(first, randomBytes(32).toString("base64url"))).status).toBe(400);
  const second = (await browser(authorize())).location ?? "";
  expect((await redeem(second)).status).toBe(200);
  expect((await redeem(second)).status).toBe(400);
});

test.each([
  ["another address", { redirect_uri: "https://evil.example/callback" }],
  ["another path at the app", { redirect_uri: "https://even.eslee.io/other" }],
  ["the address of another app", { redirect_uri: "https://yomi.eslee.io/api/auth/callback/eslee" }],
  ["an unknown app", { client_id: "evil" }],
])("a signed-in person is not sent to %s", async (_, changes) => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  const { location } = await browser(authorize(changes));
  expect(new URL(location ?? "", SITE).href).toContain(`${SITE}/problem?`);
});

test("an app must use PKCE", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  const { location } = await browser(authorize({ code_challenge: "", code_challenge_method: "" }));
  const answer = new URL(location ?? "", SITE);
  expect(answer.searchParams.get("error")).toBeTruthy();
  expect(answer.searchParams.get("code")).toBeNull();
});

test("nobody can change the app's request on the way", async () => {
  const browser = open();
  const request = await startAt(browser);
  const changed = request.replace("even-state", "other-state");
  const { status, data } = await askForCode(browser, "theo@example.com", changed);
  expect({ status, data }).toMatchObject({ status: 400, data: { error: "invalid_signature" } });
  expect(emails).toEqual([]);
});

test("a person cannot add an app", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  const app = { redirect_uris: ["https://evil.example/callback"], client_name: "Even" };
  for (const path of ["create-client", "register"])
    expect((await browser(`/api/auth/oauth2/${path}`, app)).status).toBe(404);
});

test("asking again sends the same code, and three wrong tries end it", async () => {
  const browser = open();
  await askForCode(browser, "theo@example.com");
  const code = lastCode();
  const wrong = code === "000000" ? "111111" : "000000";
  expect((await enterCode(browser, "theo@example.com", wrong)).data.code).toBe("INVALID_OTP");
  await askForCode(browser, "theo@example.com");
  expect(lastCode()).toBe(code);
  await enterCode(browser, "theo@example.com", wrong);
  await enterCode(browser, "theo@example.com", wrong);
  const late = await enterCode(browser, "theo@example.com", code);
  expect(late).toMatchObject({ status: 403, data: { code: "TOO_MANY_ATTEMPTS" } });
});

/** Asks for a code as a visitor from this address. */
const askFrom = (visitor: string, email: string) =>
  open()(SEND_CODE, { email, type: "sign-in" }, { "x-vercel-forwarded-for": visitor });

/** Lets time pass, long enough for the limits of Better Auth to start again. */
const wait = (minutes: number) => vi.setSystemTime(Date.now() + minutes * 60_000);

test("one visitor gets ten codes a day for an address, however it is written", async () => {
  vi.setSystemTime("2027-03-01T10:00:00Z");
  const spellings = ["theo@example.com", "THEO@example.com", "Theo@Example.com"];
  for (let i = 0; i < 10; i++) {
    expect((await askFrom("203.0.113.1", spellings[i % 3] ?? "")).status).toBe(200);
    wait(8);
  }
  const code = lastCode();
  for (let i = 0; i < 5; i++) {
    const late = await askFrom("203.0.113.1", "theo@example.com");
    expect(late).toMatchObject({ status: 429, data: { code: "NO_MORE_CODES" } });
  }
  expect(emails).toHaveLength(10);

  // That does not lock out the owner of the address, and the last code still gets them in.
  expect((await askFrom("203.0.113.2", "theo@example.com")).status).toBe(200);
  expect(lastCode()).toBe(code);
  expect((await enterCode(open(), "theo@example.com", code)).status).toBe(200);

  vi.setSystemTime("2027-03-02T00:00:00Z");
  expect((await askFrom("203.0.113.1", "theo@example.com")).status).toBe(200);
  expect(await db.select().from(codeCount)).toHaveLength(4);
});

test("nobody can guess on with new codes after the last one of the day", async () => {
  vi.setSystemTime("2027-03-01T10:00:00Z");
  let guesses = 0;
  for (let i = 0; i < 25; i++) {
    await askFrom("203.0.113.1", "theo@example.com");
    for (let j = 0; j < 4; j++) {
      const { data } = await enterCode(open(), "theo@example.com", "000000");
      if (data.code === "INVALID_OTP" && (await db.select().from(verification)).length) guesses++;
    }
    wait(11);
  }
  expect(guesses).toBeLessThanOrEqual(30);
});

test.each([
  ["a visitor", 30, (i: number) => ["203.0.113.1", `p${i}@example.com`] as const],
  ["an address", 40, (i: number) => [`203.0.113.${i}`, "theo@example.com"] as const],
  ["everybody", 90, (i: number) => [`203.0.113.${i}`, `p${i}@example.com`] as const],
])("%s gets at most %i codes a day, also when they ask together", async (_, max, who) => {
  const answers = await Promise.all(
    Array.from({ length: 100 }, (_, i) => {
      const [visitor, email] = who(i);
      return isOverLimit(db, email, visitor);
    }),
  );
  expect(answers.filter((isOver) => !isOver)).toHaveLength(max);
});

test("something that is not an address does not count as an email", async () => {
  for (const email of ["theo@example", "", `${"a".repeat(5000)}@example.com`]) {
    const answer = await askFrom("203.0.113.1", email);
    expect(answer).toMatchObject({ status: 400, data: { code: "INVALID_EMAIL" } });
  }
  expect(await db.select().from(codeCount)).toHaveLength(0);
});

test("a code is only for signing in", async () => {
  await signIn(open(), "theo@example.com");
  for (const type of ["email-verification", "forget-password", undefined])
    expect((await open()(SEND_CODE, { email: "theo@example.com", type })).status).toBe(400);
  expect(emails).toHaveLength(1);
});

test("a code that could not be sent is not reported as sent", async () => {
  vi.stubGlobal("fetch", async () => new Response("Too many requests", { status: 429 }));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const answer = await askForCode(open(), "theo@example.com");
  expect(answer).toMatchObject({ status: 424, data: { code: "EMAIL_NOT_SENT" } });
  expect(String(log.mock.calls)).toContain("Resend answered 429");
});

test("a token from Google does not open an account without a visit to Google", async () => {
  const idToken = { token: "a.b.c" };
  const answer = await open()("/api/auth/sign-in/social", { provider: "google", idToken });
  expect(answer).toMatchObject({ status: 404, data: { code: "ID_TOKEN_NOT_SUPPORTED" } });
});

test("another site cannot act for a person who is signed in", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  for (const origin of ["https://evil.example", "https://even.eslee.io"])
    expect((await browser("/api/auth/delete-user", {}, { origin })).status).toBe(403);
  expect(await db.select().from(user)).toHaveLength(1);
});

test("only the addresses in use are open", async () => {
  for (const path of ["oauth2/end-session", "oauth2/introspect", "token", "update-user", "ok"])
    expect((await open()(`/api/auth/${path}`)).status).toBe(404);
});

test("without the database, people on their way get a page and scripts get an answer", async () => {
  const shared = globalThis as { authServer?: Promise<Auth> };
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const working = shared.authServer;
  shared.authServer = Promise.reject(new Error("The database is away"));
  const visit = await open()(authorize());
  const script = await open()("/api/auth/sign-out", {});
  shared.authServer = working;
  expect(visit.location).toBe(`${SITE}/problem?down`);
  expect(script).toMatchObject({ status: 503, data: { code: "UNAVAILABLE" } });
  expect(log).toHaveBeenCalledTimes(2);
});

test("a person deletes their account", async () => {
  const browser = open();
  await signIn(browser, "theo@example.com");
  await redeem((await browser(authorize())).location ?? "");
  expect((await browser("/api/auth/delete-user", {})).status).toBe(200);
  expect(await db.select().from(user)).toEqual([]);
  expect(await db.select().from(session)).toEqual([]);
});

test.each([
  ["same-site", "https://even.eslee.io/", 0],
  ["cross-site", `${SITE}/`, 1],
])("a sign-out that is %s ends at %s", async (from, end, sessions) => {
  await askForCode(open(), "theo@example.com");
  const { headers } = await auth.api.signInEmailOTP({
    body: { email: "theo@example.com", otp: lastCode() },
    returnHeaders: true,
  });
  const answer = await signOut(
    new NextRequest(`${SITE}/sign-out?app=even`, {
      headers: {
        "sec-fetch-site": from,
        cookie: headers
          .getSetCookie()
          .map((cookie) => cookie.split(";")[0])
          .join("; "),
      },
    }),
  );
  expect(answer.headers.get("location")).toBe(end);
  expect(await db.select().from(session)).toHaveLength(sessions);
});

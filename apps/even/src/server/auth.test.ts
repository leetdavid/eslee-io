import { account, session, user } from "@eslee/db/auth-schema";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { GET as signInRoute } from "@/app/sign-in/route";
import { type Auth, createAuth } from "@/server/auth";
import { type Database, openPglite } from "@/server/database";

const SITE = "http://localhost:3013";
const THERE = "http://localhost:3014/api/auth/oauth2";
let db: Database;
let auth: Auth;
/** Who auth.eslee.io says has signed in. */
let person: Record<string, unknown>;

beforeAll(async () => {
  db = await openPglite();
  auth = createAuth(db);
  (globalThis as { evenAuth?: Promise<Auth> }).evenAuth = Promise.resolve(auth);
  vi.stubGlobal("fetch", async (url: string | URL, init?: RequestInit) => {
    if (String(url) === `${THERE}/userinfo`) return Response.json(person);
    if (String(url) !== `${THERE}/token`) throw new Error(`Nothing may call ${url}`);
    expect(new URLSearchParams(String(init?.body)).get("code_verifier")).toBeTruthy();
    return Response.json({ access_token: "access" });
  });
});
beforeEach(async () => {
  await db.delete(user);
  person = { sub: "eslee-1", email: "sam@example.com", email_verified: true, name: "Sam" };
});
afterAll(() => vi.unstubAllGlobals());

const cookiesOf = (answer: Response) =>
  answer.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");

const visitSignIn = (next: string, cookie = "") =>
  signInRoute(
    new NextRequest(`${SITE}/sign-in?${new URLSearchParams({ next })}`, { headers: { cookie } }),
  );

/** Goes to auth.eslee.io and comes back, the way a browser does. */
async function signIn(next = "/app") {
  const away = await visitSignIn(next);
  const request = new URL(away.headers.get("location") ?? "");
  const back = `${SITE}/api/auth/callback/eslee?code=c&state=${request.searchParams.get("state")}`;
  const answer = await auth.handler(
    new Request(back, { headers: { cookie: cookiesOf(away), "sec-fetch-mode": "navigate" } }),
  );
  return { request, location: answer.headers.get("location"), cookie: cookiesOf(answer) };
}

const people = () => db.select().from(user);

it("signs a person in through auth.eslee.io, and brings them to the page they asked for", async () => {
  const { request, location, cookie } = await signIn("/join/abc?from=chat");
  expect(request.origin + request.pathname).toBe(`${THERE}/authorize`);
  expect(Object.fromEntries(request.searchParams)).toMatchObject({
    client_id: "even",
    redirect_uri: `${SITE}/api/auth/callback/eslee`,
    code_challenge_method: "S256",
  });
  expect(location).toBe("/join/abc?from=chat");
  const here = await auth.api.getSession({ headers: new Headers({ cookie }) });
  expect(here?.user).toMatchObject({ name: "Sam", email: "sam@example.com", emailVerified: true });
  // A second visit does not go away again.
  await expect(visitSignIn("/app", cookie)).rejects.toMatchObject({
    digest: expect.stringContaining(";/app;"),
  });
});

it("finds the same person again, also after they made a new account there", async () => {
  await signIn();
  await signIn();
  person.sub = "eslee-2";
  await signIn();
  expect(await people()).toHaveLength(1);
});

it("keeps the groups of somebody who used Google here before", async () => {
  await db
    .insert(user)
    .values({ id: "sam", name: "Sam", email: "sam@example.com", emailVerified: true });
  await db
    .insert(account)
    .values({ id: "g", accountId: "google-1", providerId: "google", userId: "sam" });
  await signIn();
  expect((await people()).map(({ id }) => id)).toEqual(["sam"]);
});

it("shuts out whoever took an address before its owner signed in", async () => {
  await db.insert(user).values({ id: "sam", name: "Squatter", email: "sam@example.com" });
  await db.insert(account).values({
    id: "p",
    accountId: "sam",
    providerId: "credential",
    userId: "sam",
    password: "hash",
  });
  const expiresAt = new Date(Date.now() + 1e9);
  await db.insert(session).values({ id: "s", token: "old", userId: "sam", expiresAt });
  const { cookie } = await signIn();
  const accounts = await db.select().from(account).where(eq(account.userId, "sam"));
  expect(accounts.map(({ providerId }) => providerId)).toEqual(["eslee"]);
  const sessions = await db.select().from(session);
  expect(sessions).toHaveLength(1);
  expect(cookie).toContain(sessions[0]?.token);
});

it("has no other way in", async () => {
  const post = async (path: string, body: object) => {
    const headers = { "content-type": "application/json", origin: SITE };
    const request = { method: "POST", headers, body: JSON.stringify(body) };
    return (await auth.handler(new Request(`${SITE}/api/auth${path}`, request))).status;
  };
  const claims = Buffer.from(JSON.stringify(person)).toString("base64url");
  const idToken = { token: `e30.${claims}.signature` };
  const password = "correct horse battery";
  expect(await post("/sign-in/social", { provider: "eslee", idToken })).toBe(404);
  expect(await post("/sign-up/email", { name: "x", email: "x@example.com", password })).toBe(400);
  expect(await post("/update-user", { name: "x" })).toBe(404);
  expect(await people()).toEqual([]);
});

it("does not take an address that nobody proved", async () => {
  await signIn();
  Object.assign(person, { sub: "eslee-2", email_verified: false });
  expect((await signIn()).location).toContain("/sign-in/failed?next=%2Fapp&error=");
});

it("sends people to the page for it when a sign-in comes back without its cookie", async () => {
  const answer = await auth.handler(new Request(`${SITE}/api/auth/callback/eslee?code=c&state=s`));
  expect(answer.headers.get("location")).toContain("/sign-in/failed?error=");
});

it("keeps a name to sixty characters, and makes one from the address when there is none", async () => {
  person.name = ` ${"a".repeat(1000)}`;
  await signIn();
  Object.assign(person, { sub: "eslee-2", email: "blank@example.com", name: "  " });
  await signIn();
  expect((await people()).map(({ name }) => name).sort()).toEqual(["a".repeat(60), "blank"]);
});

import { generateKeyPairSync, sign } from "node:crypto";
import { account, user } from "@eslee/db/auth-schema";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { type Auth, createAuth } from "@/server/auth";
import { type Database, openPglite } from "@/server/database";

const password = "correct horse battery";
let db: Database;
let auth: Auth;

// Stands in for Google: one key that signs, and the address where Google publishes it.
const google = generateKeyPairSync("rsa", { modulusLength: 2048 });
const publicKey = { ...google.publicKey.export({ format: "jwk" }), kid: "test", alg: "RS256" };

beforeAll(async () => {
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== "https://www.googleapis.com/oauth2/v3/certs") throw new Error(`No ${url} in tests`);
    return Response.json({ keys: [publicKey] });
  });
  db = await openPglite();
  auth = await createAuth(db);
});
afterAll(() => vi.unstubAllGlobals());

const signUp = (email: string, name = "Sam") =>
  auth.api.signUpEmail({ body: { name, email, password } });
const signIn = (email: string) => auth.api.signInEmail({ body: { email, password } });

/** Signs in with a token that Google would have given for this address. */
function signInWithGoogle(email: string, { name = "Sam", verified = true } = {}) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    iss: "https://accounts.google.com",
    aud: "google-client-for-tests",
    sub: `google-${email}`,
    iat: now,
    exp: now + 600,
    name,
    email,
    email_verified: verified,
  };
  const body = `${part({ alg: "RS256", kid: "test" })}.${part(claims)}`;
  const signature = sign("sha256", Buffer.from(body), google.privateKey).toString("base64url");
  return auth.api.signInSocial({
    body: { provider: "google", idToken: { token: `${body}.${signature}` } },
  });
}

const userWith = async (email: string) =>
  (await db.select().from(user).where(eq(user.email, email)))[0];
const providers = async (userId: string) =>
  (await db.select().from(account).where(eq(account.userId, userId)))
    .map((row) => row.providerId)
    .sort();

/** Sends requests the way a browser does, so that the limits count them. */
const post = (path: string, body: object, address: string) =>
  auth.handler(
    new Request(`http://localhost:3013/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3013",
        "x-vercel-forwarded-for": address,
      },
      body: JSON.stringify(body),
    }),
  );

describe("sign-in", () => {
  it("works with email and password", async () => {
    await signUp("plain@example.com");
    expect((await signIn("plain@example.com")).user.email).toBe("plain@example.com");
    await expect(
      auth.api.signInEmail({ body: { email: "plain@example.com", password: "something else" } }),
    ).rejects.toThrow();
  });

  it("works with Google, for a new account and again for the same one", async () => {
    await signInWithGoogle("new@example.com");
    await signInWithGoogle("new@example.com");
    const owner = await userWith("new@example.com");
    expect(owner?.emailVerified).toBe(true);
    expect(await providers(owner?.id ?? "")).toEqual(["google"]);
  });

  it("shuts out a password nobody proved once Google proves the address", async () => {
    // Somebody signs up with an address that is not theirs, and waits.
    const { user: squatter } = await signUp("victim@example.com");
    await signInWithGoogle("victim@example.com");
    expect(await providers(squatter.id)).toEqual(["google"]);
    await expect(signIn("victim@example.com")).rejects.toThrow();
    // Only the session that Google just started is left.
    const { internalAdapter } = await auth.$context;
    expect(await internalAdapter.listSessions(squatter.id)).toHaveLength(1);
  });

  it("does not open an account for a Google address that is not proven", async () => {
    const { user: owner } = await signUp("careful@example.com");
    await expect(signInWithGoogle("careful@example.com", { verified: false })).rejects.toThrow();
    expect(await providers(owner.id)).toEqual(["credential"]);
    expect((await signIn("careful@example.com")).user.id).toBe(owner.id);
  });

  it("keeps a password on an address that was proven", async () => {
    const { user: owner } = await signUp("owner@example.com");
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, owner.id));
    await signInWithGoogle("owner@example.com");
    expect(await providers(owner.id)).toEqual(["credential", "google"]);
    expect((await signIn("owner@example.com")).user.id).toBe(owner.id);
  });
});

describe("limits", () => {
  const wrong = { email: "nobody@example.com", password: "wrong password" };

  it("counts tries from one address, also when they arrive together", async () => {
    const tries = await Promise.all(
      Array.from({ length: 60 }, () => post("/sign-in/email", wrong, "203.0.113.9")),
    );
    const statuses = tries.map((response) => response.status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(20);
    expect(statuses.filter((status) => status === 429)).toHaveLength(40);
    // Somebody else is not held up by it.
    expect((await post("/sign-in/email", wrong, "203.0.113.10")).status).toBe(401);
  });

  it("starts again after five minutes", async () => {
    const from = "203.0.113.11";
    for (let count = 0; count < 20; count++) await post("/sign-in/email", wrong, from);
    expect((await post("/sign-in/email", wrong, from)).status).toBe(429);
    const later = Date.now() + 301_000;
    const clock = vi.spyOn(Date, "now").mockReturnValue(later);
    expect((await post("/sign-in/email", wrong, from)).status).toBe(401);
    clock.mockRestore();
  });

  it("keeps a name to sixty characters, wherever it comes from", async () => {
    await signUp("long@example.com", ` ${"a".repeat(100_000)}`);
    expect((await userWith("long@example.com"))?.name).toBe("a".repeat(60));
    await signInWithGoogle("google-long@example.com", { name: "b".repeat(200) });
    expect((await userWith("google-long@example.com"))?.name).toBe("b".repeat(60));
    await signUp("blank@example.com", "   ");
    expect((await userWith("blank@example.com"))?.name).toBe("blank");
  });

  it("changes a name only through Even, which also changes it in the groups", async () => {
    expect((await post("/update-user", { name: "x" }, "203.0.113.12")).status).toBe(404);
  });
});

import { account, user } from "@eslee/db/auth-schema";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { type Auth, createAuth } from "@/server/auth";
import { type Database, openPglite } from "@/server/database";

const password = "correct horse battery";
let db: Database;
let auth: Auth;

beforeAll(async () => {
  db = await openPglite();
  auth = await createAuth(db);
});

const signUp = (email: string) => auth.api.signUpEmail({ body: { name: "Sam", email, password } });
const signIn = (email: string) => auth.api.signInEmail({ body: { email, password } });
/** What Better Auth does when a Google sign-in matches an account by address. */
const linkGoogle = async (userId: string) => {
  const { internalAdapter } = await auth.$context;
  await internalAdapter.linkAccount({ providerId: "google", accountId: `g-${userId}`, userId });
};
const providers = async (userId: string) =>
  (await db.select().from(account).where(eq(account.userId, userId))).map((row) => row.providerId);

describe("sign-in", () => {
  it("works with email and password", async () => {
    await signUp("plain@example.com");
    expect((await signIn("plain@example.com")).user.email).toBe("plain@example.com");
    await expect(
      auth.api.signInEmail({ body: { email: "plain@example.com", password: "something else" } }),
    ).rejects.toThrow();
  });

  it("shuts out a password nobody proved once Google proves the address", async () => {
    // Somebody signs up with an address that is not theirs, and waits.
    const { user: squatter } = await signUp("victim@example.com");
    await linkGoogle(squatter.id);
    expect(await providers(squatter.id)).toEqual(["google"]);
    await expect(signIn("victim@example.com")).rejects.toThrow();
    const { internalAdapter } = await auth.$context;
    expect(await internalAdapter.listSessions(squatter.id)).toEqual([]);
  });

  it("keeps a password on an address that was proven", async () => {
    const { user: owner } = await signUp("owner@example.com");
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, owner.id));
    await linkGoogle(owner.id);
    expect((await providers(owner.id)).sort()).toEqual(["credential", "google"]);
    expect((await signIn("owner@example.com")).user.id).toBe(owner.id);
  });

  it("limits how often one address can try", async () => {
    const attempt = () =>
      auth.handler(
        new Request("http://localhost:3013/api/auth/sign-in/email", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin: "http://localhost:3013",
            "x-vercel-forwarded-for": "203.0.113.9",
          },
          body: JSON.stringify({ email: "nobody@example.com", password: "wrong password" }),
        }),
      );
    const statuses: number[] = [];
    for (let count = 0; count < 21; count++) statuses.push((await attempt()).status);
    expect(statuses.slice(0, 20).every((status) => status === 401)).toBe(true);
    expect(statuses[20]).toBe(429);
  });
});

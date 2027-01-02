import { getAuth } from "@/server/auth";

/** What the pages here and the apps use. Better Auth answers on many more, and those stay closed. */
const PATHS = new Set([
  "/.well-known/openid-configuration",
  "/callback/google",
  "/delete-user",
  "/email-otp/send-verification-otp",
  "/jwks",
  "/oauth2/authorize",
  "/oauth2/token",
  "/oauth2/userinfo",
  "/sign-in/email-otp",
  "/sign-in/social",
  "/sign-out",
]);

async function handle(request: Request) {
  const path = new URL(request.url).pathname.replace("/api/auth", "");
  if (!PATHS.has(path)) return new Response(null, { status: 404 });
  try {
    const answer = await (await getAuth()).handler(request);
    if (answer.status < 500) return answer;
  } catch (problem) {
    console.error(problem);
  }
  // Somebody on their way from or to an app gets a page that says so.
  return request.headers.get("sec-fetch-mode") === "navigate"
    ? Response.redirect(new URL("/problem?down", process.env.BETTER_AUTH_URL))
    : Response.json({ code: "UNAVAILABLE" }, { status: 503 });
}

export { handle as GET, handle as POST };

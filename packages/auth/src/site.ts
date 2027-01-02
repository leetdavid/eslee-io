/** Where people sign in to every app. Locally that is `apps/auth` on its own port. */
export const AUTH_SITE =
  process.env.NODE_ENV === "production" ? "https://auth.eslee.io" : "http://localhost:3014";

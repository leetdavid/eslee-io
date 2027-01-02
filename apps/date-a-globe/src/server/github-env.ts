// This app has one GitHub OAuth app for production and one for localhost.
const pair = process.env.VERCEL_ENV === "production" ? "PROD" : "DEV";
const clientId = process.env.GITHUB_CLIENT_ID ?? process.env[`GITHUB_CLIENT_ID_${pair}`];
const clientSecret =
  process.env.GITHUB_CLIENT_SECRET ?? process.env[`GITHUB_CLIENT_SECRET_${pair}`];

export const github = clientId && clientSecret ? { clientId, clientSecret } : null;

/** Previews have no OAuth app of their own, so nobody signs in there. */
export const signInEnabled = process.env.VERCEL_ENV !== "preview" && github !== null;

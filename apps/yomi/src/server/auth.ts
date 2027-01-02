import { authOptions, esleeSignIn } from "@eslee/auth";
import { db } from "@eslee/db/client";
import { betterAuth } from "better-auth";

/** The front page for everyone who is not signed in, with a line that the last try did not work. */
export const FAILED = "/login?failed";

export const auth = betterAuth({
  ...authOptions(db),
  plugins: [esleeSignIn("yomi")],
  onAPIError: { errorURL: FAILED },
});

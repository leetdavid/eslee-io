import "server-only";

import { authOptions } from "@eslee/auth";
import { db } from "@eslee/db/client";
import { betterAuth } from "better-auth";
import { github } from "@/server/github-env";

/** Not through auth.eslee.io: what a maintainer may do depends on their access at GitHub. */
export const auth = betterAuth({
  ...authOptions(db),
  socialProviders: { ...(github && { github }) },
});

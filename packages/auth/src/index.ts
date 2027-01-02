import { db } from "@eslee/db/client";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";

import { authOptions } from "./options";
import { dropUnprovenPassword } from "./unproven-password";

export const auth = betterAuth({
  ...authOptions,
  database: drizzleAdapter(db, {
    provider: "pg",
  }),
  session: {
    cookieCache: {
      enabled: true,
      maxAge: 5 * 60, // 5 minutes
    },
  },
  databaseHooks: {
    account: {
      create: {
        before: (created) => dropUnprovenPassword(db, created),
      },
    },
  },
});

export type Session = typeof auth.$Infer.Session;
export type User = typeof auth.$Infer.Session.user;

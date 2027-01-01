import type { Config } from "drizzle-kit";

// Migration generation only diffs the schema files; it never connects.
export default {
  schema: ["../../packages/db/src/schema/auth-schema.ts", "../../packages/db/src/schema/even.ts"],
  out: "./drizzle",
  dialect: "postgresql",
} satisfies Config;

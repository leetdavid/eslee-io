import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { sslFor } from "@/lib/database-ssl";

const url = process.env.AUTH_DATABASE_URL;
if (!url || url.startsWith("pglite:"))
  throw new Error("Set AUTH_DATABASE_URL to the Railway PostgreSQL URL");

const connection = postgres(url, {
  max: 1,
  connect_timeout: 10,
  ssl: sslFor(url),
  // "already exists, skipping" on every run after the first
  onnotice: () => {},
});
try {
  await connection`set lock_timeout = '60s'`;
  await connection`select pg_advisory_lock(hashtext('auth:migrations'))`;
  await migrate(drizzle(connection), {
    migrationsFolder: fileURLToPath(new URL("../drizzle", import.meta.url)),
  });
  console.log("Auth migrations applied");
} finally {
  await connection.end();
}

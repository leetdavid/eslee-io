import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "server-only": fileURLToPath(new URL("./test/server-only.ts", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    testTimeout: 20_000,
    env: {
      BETTER_AUTH_SECRET: "only-for-tests-only-for-tests-only-for-tests",
      BETTER_AUTH_URL: "http://localhost:3013",
      GOOGLE_CLIENT_ID: "google-client-for-tests",
      GOOGLE_CLIENT_SECRET: "only-for-tests",
    },
  },
});

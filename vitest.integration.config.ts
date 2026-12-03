import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/integration/**/*.{test,spec}.ts", "packages/**/*.integration.{test,spec}.ts"],
    environment: "node",
    globals: false,
    passWithNoTests: true,
    testTimeout: 60_000,
    hookTimeout: 60_000,
    // Serial: shared external services (Odoo, Postgres, Redis) must not race.
    fileParallelism: false,
    // Phase 11 SSRF: integration uses a local in-process mock Odoo on 127.0.0.1 over http → explicit test-only opt-in.
    env: {
      ODOO_ALLOW_PRIVATE_NETWORKS: "1",
      ODOO_ALLOW_INSECURE_HTTP: "1",
    },
  },
});

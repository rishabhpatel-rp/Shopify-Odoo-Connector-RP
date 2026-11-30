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
  },
});

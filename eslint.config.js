import js from "@eslint/js";
import tseslint from "typescript-eslint";
import globals from "globals";

export default tseslint.config(
  {
    ignores: [
      "node_modules/",
      "**/dist/",
      "**/build/",
      "coverage/",
      ".turbo/",
      "odoo_module/",
      "app/build/",
      "app/.vite/",
      "app/.react-router/",
      "**/*.generated.ts",
      "**/generated/",
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node } },
    rules: {
      "no-console": "off",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/consistent-type-imports": ["error", { prefer: "type-imports" }],
      "@typescript-eslint/no-explicit-any": "warn",
    },
  },
  // Phase-1 tenant lint (§0 rule 3 / Phase 1 AC): block unscoped Prisma list/delete APIs.
  // Prefer packages/core tenancy helpers (assertShopId, scopeQuery, TenantScopedRepo).
  {
    files: ["packages/**/*.{ts,tsx}", "app/**/*.{ts,tsx}"],
    ignores: ["**/*.test.ts", "**/db.server.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "CallExpression[callee.object.name='prisma'][callee.property.name=/^(findMany|deleteMany|updateMany)$/]",
          message:
            "E_TENANT_ISOLATION: do not call prisma.findMany/deleteMany/updateMany directly — scope by shopId via @shopify-odoo/core tenancy helpers.",
        },
      ],
    },
  },
  {
    files: ["**/*.{js,mjs,cjs}"],
    ...tseslint.configs.disableTypeChecked,
  },
);

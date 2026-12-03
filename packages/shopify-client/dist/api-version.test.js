import { describe, expect, it } from "vitest";
import { SHOPIFY_API_VERSION, SHOPIFY_GRAPHQL_PATH } from "./api-version.js";
describe("Shopify API version pinning", () => {
    it("pins a single stable version", () => {
        expect(SHOPIFY_API_VERSION).toBe("2026-10");
        expect(SHOPIFY_GRAPHQL_PATH).toBe(`/admin/api/${SHOPIFY_API_VERSION}/graphql.json`);
    });
});
//# sourceMappingURL=api-version.test.js.map
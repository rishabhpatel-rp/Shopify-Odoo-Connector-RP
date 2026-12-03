import { describe, expect, it, vi } from "vitest";
import { mockHandlerContext } from "./test-helpers.js";
import { metafieldHandler } from "./metafields.js";
describe("metafieldHandler", () => {
    it("dry-run plans metafieldsSet for odoo_to_shopify", async () => {
        const result = await metafieldHandler.handle(mockHandlerContext({ dryRun: true }), {
            direction: "odoo_to_shopify",
            values: [{ ownerId: "gid://shopify/Product/1", key: "care_guide", value: "Hand wash" }],
        });
        expect(result.ok).toBe(true);
        expect(result.writesPlanned[0]?.action).toBe("metafieldsSet");
    });
    it("writes Odoo field shopify_to_odoo", async () => {
        const write = vi.fn(async () => true);
        const ctx = mockHandlerContext({
            odoo: { searchRead: vi.fn(async () => []), create: vi.fn(async () => 1), write },
        });
        const result = await metafieldHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            values: [
                {
                    ownerId: "gid://shopify/Product/1",
                    key: "care_guide",
                    value: "X",
                    odooId: 7,
                    odooField: "description",
                    odooModel: "product.template",
                },
            ],
        });
        expect(result.ok).toBe(true);
        expect(write).toHaveBeenCalledWith("product.template", [7], { description: "X" });
    });
    it("writes app-owned metafields in $app namespace (shopify.dev custom-data)", async () => {
        const graphql = vi.fn(async () => ({ data: { metafieldsSet: { userErrors: [] } }, userErrors: [] }));
        const ctx = mockHandlerContext({ shopify: { graphql: graphql } });
        const result = await metafieldHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            values: [{ ownerId: "gid://shopify/Product/1", key: "odoo_id", value: "42" }],
        });
        expect(result.ok).toBe(true);
        expect(graphql).toHaveBeenCalledWith(expect.stringContaining("metafieldsSet"), expect.objectContaining({
            metafields: [expect.objectContaining({ namespace: "$app", key: "odoo_id", type: "single_line_text_field" })],
        }));
    });
    it("honors explicit merchant namespace when provided", async () => {
        const graphql = vi.fn(async () => ({ data: { metafieldsSet: { userErrors: [] } }, userErrors: [] }));
        const ctx = mockHandlerContext({ shopify: { graphql: graphql } });
        await metafieldHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            values: [{ ownerId: "gid://shopify/Product/1", key: "care_guide", value: "X", namespace: "custom" }],
        });
        expect(graphql).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ metafields: [expect.objectContaining({ namespace: "custom" })] }));
    });
});
//# sourceMappingURL=metafields.test.js.map
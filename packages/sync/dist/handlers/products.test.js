import { describe, expect, it } from "vitest";
import { computeProductOwnershipHash, productHandler, SHOPIFY_PRODUCT_OPTION_LIMIT, } from "./products.js";
import { mockHandlerContext } from "./test-helpers.js";
describe("productHandler", () => {
    const template = { id: 7, name: "Desk Lamp", list_price: 49.99, default_code: "LAMP-1", sale_ok: true, active: true };
    it("dry-run plans Shopify upsert from Odoo template", async () => {
        const ctx = mockHandlerContext({ dryRun: true });
        const payload = { direction: "odoo_to_shopify", odooTemplate: template };
        const result = await productHandler.handle(ctx, payload);
        expect(result.ok).toBe(true);
        expect(result.dryRun).toBe(true);
        expect(result.writesApplied).toBe(0);
        expect(result.writesPlanned.some((w) => w.action === "productSet")).toBe(true);
        expect(result.ownershipHash).toBeTruthy();
    });
    it("applies Odoo writes when shopify_to_odoo and not dry-run", async () => {
        const ctx = mockHandlerContext({ dryRun: false });
        const payload = {
            direction: "shopify_to_odoo",
            shopifyProduct: {
                title: "Desk",
                handle: "desk",
                vendor: "",
                productType: "",
                status: "ACTIVE",
                sku: "D-1",
                price: "10.00",
                currencyCode: "USD",
                variants: [{ title: "Default", sku: "D-1", price: "10.00", selectedOptions: [] }],
                odooId: null,
                odooModel: "product.template",
            },
        };
        const result = await productHandler.handle(ctx, payload);
        expect(result.writesApplied).toBeGreaterThan(0);
        expect(ctx.odoo.create).toHaveBeenCalled();
    });
    it("exposes option limit policy constant", () => {
        expect(SHOPIFY_PRODUCT_OPTION_LIMIT).toBe(3);
    });
    it("ownership hash is stable for same input", () => {
        const view = {
            title: "A",
            handle: "a",
            vendor: "",
            productType: "",
            status: "ACTIVE",
            sku: "A",
            price: "1",
            currencyCode: "USD",
            variants: [],
            odooId: 1,
            odooModel: "product.template",
        };
        expect(computeProductOwnershipHash(view, "odoo")).toBe(computeProductOwnershipHash(view, "odoo"));
    });
});
//# sourceMappingURL=products.test.js.map
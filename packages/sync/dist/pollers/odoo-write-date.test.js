import { describe, expect, it } from "vitest";
import { entityForOdooModel, isOdooToShopifyDirection, newestWriteDate, odooWriteDateSince, shapeOdooToShopifyPayload, } from "./odoo-write-date.js";
describe("odoo write_date poller (Odoo→Shopify)", () => {
    it("maps Odoo models to entities", () => {
        expect(entityForOdooModel("product.template")?.entityType).toBe("product");
        expect(entityForOdooModel("res.partner")?.entityType).toBe("customer");
        expect(entityForOdooModel("stock.quant")?.entityType).toBe("inventory");
        expect(entityForOdooModel("nope")).toBeUndefined();
    });
    it("Odoo→Shopify direction filter (bidirectional/both/odoo_to_shopify)", () => {
        expect(isOdooToShopifyDirection("odoo_to_shopify")).toBe(true);
        expect(isOdooToShopifyDirection("bidirectional")).toBe(true);
        expect(isOdooToShopifyDirection("both")).toBe(true);
        expect(isOdooToShopifyDirection("shopify_to_odoo")).toBe(false);
        expect(isOdooToShopifyDirection("disabled")).toBe(false);
    });
    it("UTC ISO → Odoo naive 'YYYY-MM-DD HH:MM:SS'", () => {
        expect(odooWriteDateSince("2026-12-03T10:00:00.000Z")).toBe("2026-12-03 10:00:00");
    });
    it("tracks newest write_date across batch", () => {
        expect(newestWriteDate([{ write_date: "2026-12-03 10:00:00" }, { write_date: "2026-12-03 09:00:00" }], "2026-12-02 00:00:00")).toBe("2026-12-03 10:00:00");
    });
    it("shapes Odoo→Shopify payloads per entity", () => {
        expect(shapeOdooToShopifyPayload("product", { id: 1, name: "X" })).toMatchObject({ direction: "odoo_to_shopify", odooTemplate: { id: 1 } });
        expect(shapeOdooToShopifyPayload("customer", { id: 2 })).toMatchObject({ direction: "odoo_to_shopify", odooPartner: { id: 2 } });
        expect(shapeOdooToShopifyPayload("inventory", { id: 3, product_id: [9, "P"], quantity: 4 })).toMatchObject({ direction: "odoo_to_shopify", odooQuant: { id: 3 }, odooProductId: 9 });
    });
});
//# sourceMappingURL=odoo-write-date.test.js.map
import { describe, expect, it } from "vitest";
import { INVENTORY_COMPARE_GUARD_FIELD, inventoryHandler, mapOdooQuantToShopifyAdjust } from "./inventory.js";
import { mockHandlerContext } from "./test-helpers.js";
describe("inventoryHandler", () => {
    it("maps stock.quant to compare-guard adjust payload", () => {
        const mapped = mapOdooQuantToShopifyAdjust({ product_id: [1, "SKU-1"], available_quantity: 5, quantity: 8 }, "WH1", "available_quantity");
        expect(mapped.available).toBe(5);
        expect(mapped.compareAt).toBe(5);
        expect(INVENTORY_COMPARE_GUARD_FIELD).toBe("changeFromQuantity"); // shopify-dev 2026-10 verified
    });
    it("dry-run plans inventorySetQuantities", async () => {
        const ctx = mockHandlerContext({ dryRun: true });
        const result = await inventoryHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            odooQuant: { available_quantity: 2 },
        });
        expect(result.ok).toBe(true);
        expect(result.writesPlanned[0]?.action).toBe("inventorySetQuantities");
    });
    it("skips shopify_to_odoo when reverseSync disabled", async () => {
        const ctx = mockHandlerContext({
            settings: {
                ...mockHandlerContext().settings,
                inventory: { ...mockHandlerContext().settings.inventory, reverseSync: false },
            },
        });
        const result = await inventoryHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyLevel: {
                inventoryItemSku: "X",
                locationName: "Main",
                available: 1,
                odooModel: "stock.quant",
                odooWarehouse: "Main",
            },
        });
        expect(result.skipped).toBe(true);
    });
});
//# sourceMappingURL=inventory.test.js.map
import { describe, expect, it, type vi } from "vitest";
import { inventoryHandler, type InventorySyncPayload } from "./inventory.js";
import { mockHandlerContext } from "./test-helpers.js";

describe("Wave D2 inventory", () => {
  it("two products same location → only target quant written (product_id+location_id)", async () => {
    const ctx = mockHandlerContext({ mappings: { location: [{ enabled: true, shopifyLocationId: "gid://shopify/Location/9", odooWarehouseId: 1 }], payment: [], shipping: [], tax: [], journal: [], pricelist: [] }, settings: { ...mockHandlerContext().settings, inventory: { ...mockHandlerContext().settings.inventory, reverseSync: true } } });
    const sr = ctx.odoo.searchRead as ReturnType<typeof vi.fn>;
    sr.mockImplementation(async (model: string, domain: unknown[]) => {
      if (model === "product.product") return [{ id: 100 }];
      if (model === "stock.quant") { expect(domain).toContainEqual(["product_id", "=", 100]); expect(domain).toContainEqual(["location_id", "=", 5]); return [{ id: 777 }]; }
      return [];
    });
    // resolveOdooStockLocationId path
    (ctx.odoo.searchRead as ReturnType<typeof vi.fn>).mockImplementation(async (model: string, domain: unknown[]) => {
      if (model === "product.product") return [{ id: 100 }];
      if (model === "stock.location") return [{ id: 5 }];
      if (model === "stock.warehouse") return [{ id: 1, lot_stock_id: [5] }];
      if (model === "stock.quant") { expect(domain).toContainEqual(["product_id", "=", 100]); expect(domain).toContainEqual(["location_id", "=", 5]); return [{ id: 777 }]; }
      return [];
    });
    const p: InventorySyncPayload = { direction: "shopify_to_odoo", shopifyLevel: { inventoryItemSku: "A", locationName: "Main", available: 3, odooModel: "stock.quant", odooWarehouse: "Main" }, inventoryItemGid: "gid://shopify/InventoryItem/1", locationGid: "gid://shopify/Location/9" };
    const r = await inventoryHandler.handle(ctx, p);
    expect(r.ok).toBe(true);
    expect(ctx.odoo.write).toHaveBeenCalledWith("stock.quant", [777], { quantity: 3 });
  });
});

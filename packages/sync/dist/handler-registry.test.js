import { describe, expect, it } from "vitest";
import { customerHandler } from "./handlers/customers.js";
import { productHandler } from "./handlers/products.js";
import { mockHandlerContext } from "./handlers/test-helpers.js";
import { EntityHandlerRegistry } from "./handler-registry.js";
describe("EntityHandlerRegistry", () => {
    it("dispatches by entityType", async () => {
        const registry = new EntityHandlerRegistry([productHandler, customerHandler]);
        const ctx = mockHandlerContext({ dryRun: true });
        const result = await registry.run("product", ctx, {
            direction: "odoo_to_shopify",
            odooTemplate: { name: "X", list_price: 1 },
        });
        expect(result.entityType).toBe("product");
        expect(result.ok).toBe(true);
    });
    it("returns error when handler missing", async () => {
        const registry = new EntityHandlerRegistry([]);
        const result = await registry.run("order", mockHandlerContext(), {});
        expect(result.ok).toBe(false);
        expect(result.errors?.[0]).toMatch(/No handler/);
    });
});
//# sourceMappingURL=handler-registry.test.js.map
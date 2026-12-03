import { describe, expect, it } from "vitest";
import { manualDirectionForEntity } from "./manual-direction.js";
describe("manualDirectionForEntity", () => {
    it("orders and products go shopify_to_odoo", () => {
        expect(manualDirectionForEntity("order")).toBe("shopify_to_odoo");
        expect(manualDirectionForEntity("product")).toBe("shopify_to_odoo");
        expect(manualDirectionForEntity("customer")).toBe("shopify_to_odoo");
    });
    it("fulfillment goes odoo_to_shopify", () => {
        expect(manualDirectionForEntity("fulfillment")).toBe("odoo_to_shopify");
    });
});
//# sourceMappingURL=manual-direction.test.js.map
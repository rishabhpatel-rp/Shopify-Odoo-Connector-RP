import { describe, expect, it } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
import { lotHandler, nearestExpiryDate } from "./lots.js";
describe("lotHandler", () => {
    it("picks nearest expiry", () => {
        expect(nearestExpiryDate([
            { expiration_date: "2027-06-01" },
            { expiration_date: "2027-01-15" },
        ])).toBe("2027-01-15");
    });
    it("dry-run writes metafield plan", async () => {
        const ctx = mockHandlerContext({
            dryRun: true,
            settings: { ...DEFAULT_SYNC_SETTINGS, lot: { ...DEFAULT_SYNC_SETTINGS.lot, enabled: true } },
        });
        const result = await lotHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            odooProductId: 1,
            productVariantGid: "gid://shopify/ProductVariant/1",
            lots: [{ expiration_date: "2027-03-01" }],
        });
        expect(result.ok).toBe(true);
        expect(result.writesPlanned[0]?.action).toBe("metafieldsSet");
    });
});
//# sourceMappingURL=lots.test.js.map
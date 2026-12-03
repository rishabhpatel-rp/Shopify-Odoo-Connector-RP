import { describe, expect, it } from "vitest";
import { customerHandler } from "./customers.js";
import { mockHandlerContext } from "./test-helpers.js";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
describe("customerHandler", () => {
    it("maps Odoo partner to Shopify customer create (dry-run)", async () => {
        const ctx = mockHandlerContext({ dryRun: true });
        const result = await customerHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            odooPartner: { id: 3, name: "Jane Doe", email: "jane@example.com" },
        });
        expect(result.writesPlanned[0]?.action).toBe("customerCreate");
    });
    it("creates res.partner from Shopify customer", async () => {
        const ctx = mockHandlerContext({ dryRun: false });
        await customerHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyCustomer: {
                firstName: "Jane",
                lastName: "Doe",
                email: "jane@example.com",
                phone: null,
                company: null,
                odooId: null,
                odooModel: "res.partner",
            },
        });
        expect(ctx.odoo.create).toHaveBeenCalledWith("res.partner", expect.objectContaining({ email: "jane@example.com" }));
    });
    it("skips unmapped when policy is skip", async () => {
        const ctx = mockHandlerContext({
            settings: {
                ...DEFAULT_SYNC_SETTINGS,
                customer: { ...DEFAULT_SYNC_SETTINGS.customer, unmappedPolicy: "skip" },
            },
        });
        const result = await customerHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyCustomer: {
                firstName: "N",
                lastName: "O",
                email: null,
                phone: null,
                company: null,
                odooId: null,
                odooModel: "res.partner",
            },
        });
        expect(result.skipped).toBe(true);
    });
});
//# sourceMappingURL=customers.test.js.map
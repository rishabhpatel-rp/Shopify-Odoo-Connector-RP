import { describe, expect, it } from "vitest";
import { customerHandler } from "./customers.js";
import { mockHandlerContext } from "./test-helpers.js";
const view = { firstName: "A", lastName: "B", email: "a@b.com", phone: null, company: null, odooId: null, odooModel: "res.partner" };
describe("Wave D3 customers", () => {
    it("email match → write not create", async () => {
        const ctx = mockHandlerContext();
        ctx.odoo.searchRead.mockResolvedValue([{ id: 33 }]);
        await customerHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyCustomer: view });
        expect(ctx.odoo.create).not.toHaveBeenCalled();
        expect(ctx.odoo.write).toHaveBeenCalledWith("res.partner", [33], expect.any(Object));
    });
    it("customers/delete → archive never create", async () => {
        const ctx = mockHandlerContext();
        ctx.odoo.searchRead.mockResolvedValue([{ id: 33 }]);
        const p = { direction: "shopify_to_odoo", shopifyCustomer: view, operation: "delete" };
        const r = await customerHandler.handle(ctx, p);
        expect(r.ok).toBe(true);
        expect(ctx.odoo.create.mock.calls.length).toBe(0);
        expect(ctx.odoo.write).toHaveBeenCalledWith("res.partner", [33], { active: false });
    });
    it("address fields written to partner", async () => {
        const ctx = mockHandlerContext();
        // Handler calls applyCountry (country + state) before resolvePartnerId (email).
        ctx.odoo.searchRead
            .mockResolvedValueOnce([{ id: 44 }]) // country US
            .mockResolvedValueOnce([{ id: 55 }]) // state TX
            .mockResolvedValueOnce([]); // email match miss → create
        const withAddr = {
            ...view,
            address: {
                address1: "1 Main St",
                address2: "Suite 2",
                city: "Austin",
                province: "TX",
                zip: "78701",
                countryCode: "US",
                phone: null,
            },
        };
        await customerHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyCustomer: withAddr });
        expect(ctx.odoo.create).toHaveBeenCalledWith("res.partner", expect.objectContaining({ street: "1 Main St", street2: "Suite 2", city: "Austin", zip: "78701", country_id: 44, state_id: 55 }));
    });
});
//# sourceMappingURL=customers-d3.test.js.map
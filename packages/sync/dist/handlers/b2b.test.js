import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
import { b2bHandler, companiesQuery } from "./b2b.js";
describe("b2bHandler", () => {
    it("rejects non-Plus shops", async () => {
        const ctx = mockHandlerContext({
            settings: { ...DEFAULT_SYNC_SETTINGS, b2b: { ...DEFAULT_SYNC_SETTINGS.b2b, enabled: true } },
        });
        const result = await b2bHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            companyGid: "gid://shopify/Company/1",
            name: "Acme",
            shopPlan: { shopifyPlus: false },
        });
        expect(result.ok).toBe(false);
        expect(result.errors?.[0]).toMatch(/E_PLUS_REQUIRED/);
    });
    it("dry-run on Plus", async () => {
        const ctx = mockHandlerContext({
            dryRun: true,
            settings: { ...DEFAULT_SYNC_SETTINGS, b2b: { ...DEFAULT_SYNC_SETTINGS.b2b, enabled: true } },
        });
        const result = await b2bHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            companyGid: "gid://shopify/Company/1",
            name: "Acme",
            shopPlan: { shopifyPlus: true },
        });
        expect(result.ok).toBe(true);
        expect(result.writesApplied).toBe(0);
    });
    it("syncs company + locations to Odoo res.partner with upsert (not bare res.partner only; Plus)", async () => {
        const create = vi.fn(async (_m, _v) => 100);
        const write = vi.fn(async () => true);
        const searchRead = vi.fn(async (model, domain) => {
            if (model === "res.country")
                return [{ id: 1 }];
            if (JSON.stringify(domain).includes("parent_id"))
                return []; // no existing child
            return []; // no existing company
        });
        const ctx = mockHandlerContext({
            settings: { ...DEFAULT_SYNC_SETTINGS, b2b: { ...DEFAULT_SYNC_SETTINGS.b2b, enabled: true } },
            odoo: { searchRead, create, write },
        });
        const result = await b2bHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            companyGid: "gid://shopify/Company/1",
            name: "Acme",
            externalId: "acme-1",
            shopPlan: { shopifyPlus: true },
            locations: [{ id: "loc1", name: "Acme HQ", address1: "1 Way", city: "NYC", zip: "10001", country: "US" }],
        });
        expect(result.ok).toBe(true);
        // company created once...
        expect(create).toHaveBeenCalledWith("res.partner", expect.objectContaining({ is_company: true, ref: "acme-1" }));
        // ...plus a child location partner (not bare partner only)
        expect(create).toHaveBeenCalledWith("res.partner", expect.objectContaining({ parent_id: 100, type: "delivery", name: "Acme HQ", street: "1 Way", city: "NYC", zip: "10001", country_id: 1 }));
        expect(result.writesApplied).toBe(2);
    });
    it("upserts existing company (write, no duplicate create); still Plus-gated", async () => {
        const create = vi.fn(async () => 1);
        const write = vi.fn(async () => true);
        const searchRead = vi.fn(async (model, domain) => (model === "res.partner" && JSON.stringify(domain).includes("ref") && !JSON.stringify(domain).includes("parent_id") ? [{ id: 55 }] : []));
        const ctx = mockHandlerContext({ settings: { ...DEFAULT_SYNC_SETTINGS, b2b: { ...DEFAULT_SYNC_SETTINGS.b2b, enabled: true } }, odoo: { searchRead, create, write } });
        const result = await b2bHandler.handle(ctx, { direction: "shopify_to_odoo", companyGid: "gid://shopify/Company/1", name: "Acme", shopPlan: { shopifyPlus: true } });
        expect(result.ok).toBe(true);
        expect(write).toHaveBeenCalledWith("res.partner", [55], expect.objectContaining({ is_company: true }));
        expect(create).not.toHaveBeenCalledWith("res.partner", expect.objectContaining({ is_company: true }));
    });
    it("companiesQuery includes locations + read_companies fields", () => {
        expect(companiesQuery()).toContain("locations(first: 50)");
        expect(companiesQuery()).toContain("shippingAddress");
        expect(companiesQuery()).toContain("externalId");
    });
});
//# sourceMappingURL=b2b.test.js.map
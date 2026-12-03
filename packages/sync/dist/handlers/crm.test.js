import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
import { crmHandler } from "./crm.js";
describe("crmHandler", () => {
    it("skips without consent when required", async () => {
        const ctx = mockHandlerContext({
            settings: {
                ...DEFAULT_SYNC_SETTINGS,
                crm: { ...DEFAULT_SYNC_SETTINGS.crm, enabled: true, requireConsent: true },
            },
        });
        const result = await crmHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            checkoutToken: "tok",
            marketingConsent: false,
        });
        expect(result.skipped).toBe(true);
    });
    it("creates lead when enabled", async () => {
        const create = vi.fn(async () => 3);
        const ctx = mockHandlerContext({
            settings: {
                ...DEFAULT_SYNC_SETTINGS,
                crm: { ...DEFAULT_SYNC_SETTINGS.crm, enabled: true, requireConsent: false },
            },
            odoo: {
                searchRead: vi.fn(async () => []),
                create,
                write: vi.fn(async () => true),
            },
        });
        const result = await crmHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            checkoutToken: "abc",
            email: "a@b.test",
        });
        expect(result.ok).toBe(true);
        expect(create).toHaveBeenCalled();
    });
});
//# sourceMappingURL=crm.test.js.map
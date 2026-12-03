import { describe, expect, it, vi } from "vitest";
import { mockHandlerContext } from "./test-helpers.js";
import { refundHandler } from "./refunds.js";
describe("refundHandler", () => {
    it("dry-run plans credit note + restock return", async () => {
        const ctx = mockHandlerContext({ dryRun: true });
        const result = await refundHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyRefundGid: "gid://shopify/Refund/1",
            lines: [{ quantity: 1, amount: "10.00", restock: true }],
        });
        expect(result.ok).toBe(true);
        expect(result.writesApplied).toBe(0);
        expect(result.writesPlanned.some((w) => w.model === "account.move")).toBe(true);
        expect(result.writesPlanned.some((w) => w.model === "stock.return.picking")).toBe(true);
    });
    it("cancels sale order before delivery", async () => {
        const write = vi.fn(async () => true);
        const ctx = mockHandlerContext({
            odoo: {
                searchRead: vi.fn(async () => []),
                create: vi.fn(async () => 1),
                write,
            },
        });
        const result = await refundHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            cancelMode: "before_delivery",
            odooSaleOrderId: 9,
            lines: [],
        });
        expect(result.ok).toBe(true);
        expect(write).toHaveBeenCalledWith("sale.order", [9], { state: "cancel" });
    });
    it("creates credit note when not dry-run", async () => {
        const create = vi.fn(async () => 42);
        const ctx = mockHandlerContext({
            odoo: {
                searchRead: vi.fn(async () => []),
                create,
                write: vi.fn(async () => true),
            },
        });
        const result = await refundHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            lines: [{ quantity: 1, amount: "5.00", restock: false }],
        });
        expect(result.ok).toBe(true);
        expect(create).toHaveBeenCalled();
        expect(result.writesApplied).toBeGreaterThan(0);
    });
});
//# sourceMappingURL=refunds.test.js.map
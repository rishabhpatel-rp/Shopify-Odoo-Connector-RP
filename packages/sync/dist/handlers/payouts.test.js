import { describe, expect, it, vi } from "vitest";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
import { buildPayoutJournalLines, payoutHandler } from "./payouts.js";
describe("payoutHandler", () => {
    const base = {
        direction: "shopify_to_odoo",
        shopifyPayoutGid: "gid://shopify/ShopifyPaymentsPayout/1",
        netAmount: "100.00",
        currencyCode: "USD",
        lines: [
            { type: "fee", amount: "2.50", currencyCode: "USD" },
            { type: "refund", amount: "10.00", currencyCode: "USD" },
        ],
    };
    it("builds a balanced journal with fees and refunds", () => {
        const lines = buildPayoutJournalLines(base);
        const debit = lines.reduce((s, l) => s + l.debit, 0);
        const credit = lines.reduce((s, l) => s + l.credit, 0);
        expect(debit).toBeCloseTo(credit, 2);
    });
    it("dry-run with payout enabled", async () => {
        const ctx = mockHandlerContext({
            dryRun: true,
            settings: {
                ...DEFAULT_SYNC_SETTINGS,
                payout: { ...DEFAULT_SYNC_SETTINGS.payout, enabled: true },
            },
        });
        const result = await payoutHandler.handle(ctx, base);
        expect(result.ok).toBe(true);
        expect(result.writesApplied).toBe(0);
        expect(result.writesPlanned.length).toBeGreaterThan(1);
    });
    it("skips when disabled", async () => {
        const result = await payoutHandler.handle(mockHandlerContext(), base);
        expect(result.skipped).toBe(true);
    });
    it("idempotent skip when move exists", async () => {
        const ctx = mockHandlerContext({
            settings: {
                ...DEFAULT_SYNC_SETTINGS,
                payout: { ...DEFAULT_SYNC_SETTINGS.payout, enabled: true },
            },
            odoo: {
                searchRead: vi.fn(async () => [{ id: 1 }]),
                create: vi.fn(async () => 1),
                write: vi.fn(async () => true),
            },
        });
        const result = await payoutHandler.handle(ctx, base);
        expect(result.skipped).toBe(true);
        expect(result.skipReason).toMatch(/already posted/);
    });
});
//# sourceMappingURL=payouts.test.js.map
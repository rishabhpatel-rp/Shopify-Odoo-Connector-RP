import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { adaptWebhookPayload } from "../webhook-to-payload.js";
import { mockHandlerContext } from "./test-helpers.js";
import { orderHandler } from "./orders.js";
import { refundHandler, refundUnitPrice } from "./refunds.js";
function fixture(name) {
    return JSON.parse(readFileSync(fileURLToPath(new URL(`../fixtures/${name}`, import.meta.url)), "utf8"));
}
describe("Batch 3 partial refund fixture", () => {
    it("raw partial refunds/create → adapter keeps partial quantity + amount", () => {
        const p = adaptWebhookPayload("refund", fixture("refunds-partial.webhook.json"), "refunds/create");
        expect(p.lines).toHaveLength(1);
        expect(p.lines[0].quantity).toBe(1); // 1 of 3 refunded, not full line
        expect(p.lines[0].amount).toBe("5.00");
        expect(p.lines[0].restock).toBe(false);
        expect(p.shopifyOrderGid).toBe("gid://shopify/Order/123");
        expect(p.shopifyRefundGid).toBe("gid://shopify/Refund/9002");
    });
    it("partial refund → partial Odoo credit note (nested invoice_line_ids, per-unit price)", async () => {
        const create = vi.fn(async (_model, _values) => 42);
        const ctx = mockHandlerContext({ odoo: { searchRead: vi.fn(async () => []), create, write: vi.fn(async () => true), callMethod: vi.fn(async () => []) } });
        const p = adaptWebhookPayload("refund", fixture("refunds-partial.webhook.json"), "refunds/create");
        const r = await refundHandler.handle(ctx, p);
        expect(r.ok).toBe(true);
        const moveCall = create.mock.calls.find((c) => c[0] === "account.move");
        expect(moveCall).toBeTruthy();
        const vals = moveCall[1];
        expect(vals["move_type"]).toBe("out_refund");
        const lines = vals["invoice_line_ids"];
        expect(lines).toHaveLength(1);
        expect(lines[0][2]["quantity"]).toBe(1);
        expect(lines[0][2]["price_unit"]).toBe(5);
        expect(vals["ref"]).toBe("gid://shopify/Refund/9002");
        // partial refund does NOT restock in this fixture → no return picking
        expect(create.mock.calls.some((c) => c[0] === "stock.return.picking")).toBe(false);
    });
    it("credit note linked to Odoo invoice via reversed_entry_id when resolvable", async () => {
        const create = vi.fn(async (_model, _values) => 42);
        const ctx = mockHandlerContext({
            odoo: {
                searchRead: vi.fn(async (model) => (model === "sale.order" ? [{ id: 9, invoice_ids: [77], partner_id: [5, "Customer"] }] : [])),
                create,
                write: vi.fn(async () => true),
                callMethod: vi.fn(async () => []),
            },
            resolveEntityLink: vi.fn(async () => ({ odooModel: "sale.order", odooId: "9" })),
        });
        const p = adaptWebhookPayload("refund", fixture("refunds-partial.webhook.json"), "refunds/create");
        await refundHandler.handle(ctx, p);
        const moveCall = create.mock.calls.find((c) => c[0] === "account.move");
        const vals = moveCall[1];
        expect(vals["reversed_entry_id"]).toBe(77); // Odoo account.move reversal link
        expect(vals["partner_id"]).toBe(5);
    });
});
describe("Batch 3 cancel-before-delivery fixtures", () => {
    it("raw orders/cancelled (unfulfilled) → cancel sale.order, no partner create, no credit note", async () => {
        const callMethod = vi.fn(async () => []);
        const create = vi.fn(async (_model, _values) => 1);
        const searchRead = vi.fn(async (model, domain) => {
            if (model !== "sale.order")
                return [];
            const d = JSON.stringify(domain);
            if (d.includes("client_order_ref"))
                return [{ id: 9 }];
            if (d.includes("delivery_status"))
                return [{ delivery_status: "pending" }];
            return [];
        });
        const ctx = mockHandlerContext({ odoo: { searchRead, create, write: vi.fn(async () => true), callMethod } });
        const payload = adaptWebhookPayload("order", fixture("orders-cancelled-before-delivery.webhook.json"), "orders/cancelled");
        const r = await orderHandler.handle(ctx, payload);
        expect(r.ok).toBe(true);
        expect(r.writesApplied).toBe(1);
        expect(callMethod).toHaveBeenCalledWith("sale.order", "action_cancel", [[9]], undefined);
        // no duplicate partner creation on cancel-before-delivery; no credit note from order handler
        expect(create.mock.calls.some((c) => c[0] === "res.partner")).toBe(false);
        expect(create.mock.calls.some((c) => c[0] === "account.move")).toBe(false);
    });
    it("cancel-before-delivery refund mode cancels SO and creates NO credit note", async () => {
        const callMethod = vi.fn(async () => []);
        const create = vi.fn(async (_model, _values) => 1);
        const ctx = mockHandlerContext({ odoo: { searchRead: vi.fn(async () => []), create, write: vi.fn(async () => true), callMethod } });
        const r = await refundHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyOrderGid: "gid://shopify/Order/123",
            cancelMode: "before_delivery",
            odooSaleOrderId: 9,
            lines: [],
        });
        expect(r.ok).toBe(true);
        expect(callMethod).toHaveBeenCalledWith("sale.order", "action_cancel", [[9]]);
        expect(create.mock.calls.some((c) => c[0] === "account.move")).toBe(false);
    });
    it("cancel-before-delivery resolves sale.order via EntityLink when id not passed", async () => {
        const callMethod = vi.fn(async () => []);
        const ctx = mockHandlerContext({
            odoo: { searchRead: vi.fn(async () => []), create: vi.fn(async (_model, _values) => 1), write: vi.fn(async () => true), callMethod },
            resolveEntityLink: vi.fn(async () => ({ odooModel: "sale.order", odooId: "11" })),
        });
        const r = await refundHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyOrderGid: "gid://shopify/Order/123", cancelMode: "before_delivery", lines: [] });
        expect(r.ok).toBe(true);
        expect(callMethod).toHaveBeenCalledWith("sale.order", "action_cancel", [[11]]);
    });
});
describe("refundUnitPrice", () => {
    it("subtotal for refunded qty → per-unit price_unit", () => {
        expect(refundUnitPrice({ quantity: 2, amount: "8.00", restock: false })).toBe(4);
        expect(refundUnitPrice({ quantity: 1, amount: "5.00", restock: false })).toBe(5);
        expect(refundUnitPrice({ quantity: 0, amount: "5.00", restock: false })).toBe(5);
    });
});
//# sourceMappingURL=refunds-partial-cancel.test.js.map
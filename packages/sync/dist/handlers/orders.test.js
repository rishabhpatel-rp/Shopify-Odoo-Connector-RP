import { describe, expect, it } from "vitest";
import { buildOrderLinePlaceholders, orderHandler } from "./orders.js";
import { mockHandlerContext } from "./test-helpers.js";
const sampleOrder = {
    name: "#1001",
    email: "buyer@example.com",
    totalPrice: "120.00",
    currencyCode: "USD",
    lineItems: [{ title: "Widget", quantity: 2, price: "60.00", sku: "W-1" }],
    customerName: "Buyer",
    odooId: null,
    odooModel: "sale.order",
    financialStatus: "paid",
    note: null,
};
describe("orderHandler", () => {
    it("adds tax and shipping placeholders", () => {
        const lines = buildOrderLinePlaceholders(sampleOrder);
        expect(lines.some((l) => l.kind === "tax")).toBe(true);
        expect(lines.some((l) => l.kind === "shipping")).toBe(true);
        expect(lines.some((l) => l.kind === "product")).toBe(true);
    });
    it("dry-run includes invoice plan step", async () => {
        const ctx = mockHandlerContext({ dryRun: true });
        const result = await orderHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyOrder: sampleOrder,
        });
        expect(result.writesPlanned.some((w) => w.action === "action_create_invoices")).toBe(true);
        expect(result.writesApplied).toBe(0);
    });
    it("live path creates sale.order and lines via mock Odoo", async () => {
        const ctx = mockHandlerContext({ dryRun: false, settings: { ...mockHandlerContext().settings, order: { ...mockHandlerContext().settings.order, autoInvoice: false, autoRegisterPayment: false } } });
        const result = await orderHandler.handle(ctx, {
            direction: "shopify_to_odoo",
            shopifyOrder: sampleOrder,
        });
        expect(result.writesApplied).toBeGreaterThan(1);
        expect(ctx.odoo.create).toHaveBeenCalledWith("sale.order", expect.any(Object));
    });
});
//# sourceMappingURL=orders.test.js.map
import { describe, expect, it, vi } from "vitest";
import { buildOrderLinePlaceholders, orderHandler } from "./orders.js";
import { mockHandlerContext } from "./test-helpers.js";
import { EMPTY_SYNC_MAPPINGS } from "./types.js";

const sampleOrder = {
  name: "#1001",
  email: "buyer@example.com",
  totalPrice: "120.00",
  currencyCode: "USD",
  lineItems: [{ title: "Widget", quantity: 2, price: "60.00", sku: "W-1" }],
  customerName: "Buyer",
  odooId: null,
  odooModel: "sale.order" as const,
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

  const noInvoice = { autoInvoice: false, autoRegisterPayment: false };
  function liveCtx(overrides: Parameters<typeof mockHandlerContext>[0] = {}) {
    const base = mockHandlerContext();
    return mockHandlerContext({ ...overrides, settings: { ...base.settings, order: { ...base.settings.order, ...noInvoice } } });
  }

  it("quantity 0 stays 0, not 1", async () => {
    const ctx = liveCtx();
    await orderHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyOrder: { ...sampleOrder, lineItems: [{ title: "W", quantity: 0, price: "60.00", sku: null }] } });
    const line = vi.mocked(ctx.odoo.create).mock.calls.find((c) => c[0] === "sale.order.line")!;
    expect((line[1] as Record<string, unknown>)["product_uom_qty"]).toBe(0);
  });

  it("carrier match is exact, not substring", async () => {
    const ctx = liveCtx({ mappings: { ...EMPTY_SYNC_MAPPINGS, shipping: [{ shopifyShippingHandle: "Standard", odooCarrierId: 1, enabled: true }] } });
    await orderHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyOrder: { ...sampleOrder, shippingTitle: "Standard Express", totalShipping: "5.00" } });
    const so = vi.mocked(ctx.odoo.create).mock.calls.find((c) => c[0] === "sale.order")!;
    expect((so[1] as Record<string, unknown>)["carrier_id"]).toBeUndefined();
  });

  it("add_tag merges with order note, does not clobber it", async () => {
    const ctx = liveCtx({ rules: [{ name: "t", conditions: { field: "name", op: "eq", value: "#1001" }, actions: [{ type: "add_tag", tag: "vip" }], enabled: true }] });
    await orderHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyOrder: { ...sampleOrder, note: "hello" } });
    const so = vi.mocked(ctx.odoo.create).mock.calls.find((c) => c[0] === "sale.order")!;
    expect((so[1] as Record<string, unknown>)["note"]).toBe("hello #vip");
  });
});
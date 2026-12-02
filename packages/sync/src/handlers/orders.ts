import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { odooOrderToShopifyOrder, type ShopifyOrderView } from "../mapping.js";
import type { HandlerContext, EntitySyncHandler, HandlerPlannedWrite, HandlerResult } from "./types.js";

export interface OrderLinePlaceholder {
  kind: "tax" | "shipping" | "discount" | "product";
  title: string;
  amount: string;
  odooProductId?: number;
}

export interface OrderSyncPayload {
  direction: "shopify_to_odoo";
  shopifyOrder?: ShopifyOrderView;
  shopifyOrderGid?: string;
  /** Pre-resolved service product IDs for shipping/tax lines (mapping UI Phase 5). */
  serviceProducts?: { shipping?: number; tax?: number; discount?: number };
  /** W4 paid trigger: invoice on paid. */
  paid?: boolean;
}

export const ORDER_INVOICE_METHOD = "_create_invoices" as const; // Odoo16-19 sale.order; NOT action_create_invoices (absent); remotely blocked → account.move fallback
export const ORDER_INVOICE_METHOD_PUBLIC = "action_create_invoices" as const; // tried first; verified absent on Odoo16-19
export const ORDER_CONFIRM_METHOD = "action_confirm" as const;
export const INVOICE_POST_METHOD = "action_post" as const;
export const PAYMENT_REGISTER_MODEL = "account.payment.register" as const;
export const PAYMENT_CREATE_METHOD = "action_create_payments" as const;

export function buildOrderLinePlaceholders(order: ShopifyOrderView): OrderLinePlaceholder[] {
  // R6: real totals, no `(placeholder)`. name kept for back-compat.
  const lines: OrderLinePlaceholder[] = order.lineItems.map((li) => ({ kind: "product", title: li.title, amount: li.price }));
  lines.push({ kind: "shipping", title: order.shippingTitle ?? "Shipping", amount: order.totalShipping ?? "0.00" });
  lines.push({ kind: "tax", title: "Tax", amount: order.totalTax ?? "0.00" });
  if ((order.totalDiscount ?? "0.00") !== "0.00" && Number.parseFloat(order.totalDiscount ?? "0") > 0) {
    lines.push({ kind: "discount", title: "Discount", amount: order.totalDiscount ?? "0.00" });
  }
  return lines;
}

function saleOrderFromShopify(order: ShopifyOrderView, partnerId: number, carrierId?: number): OdooRecord {
  return {
    name: order.name,
    partner_id: partnerId,
    note: order.note ?? false,
    ...(carrierId != null ? { carrier_id: carrierId } : {}),
    // amount_total intentionally NOT set — Odoo computes from lines.
  };
}

/** R6: Odoo carrier via ShippingMapping (shopifyShippingHandle ↔ shipping title). */
function carrierIdFor(order: ShopifyOrderView, ctx: HandlerContext): number | undefined {
  const maps = ctx.mappings?.shipping ?? [];
  const handle = order.shippingTitle ?? "";
  const m = maps.find((x) => x.enabled && (x.shopifyShippingHandle === handle || handle.includes(x.shopifyShippingHandle)));
  return m?.odooCarrierId;
}

function planOrderWrites(payload: OrderSyncPayload, settings: { autoInvoice: boolean; autoConfirm: boolean; autoRegisterPayment?: boolean }): HandlerPlannedWrite[] {
  if (!payload.shopifyOrder) return [];
  const planned: HandlerPlannedWrite[] = [
    { system: "odoo", action: "create", model: "sale.order", summary: `Create sale.order ${payload.shopifyOrder.name}` },
    ...payload.shopifyOrder.lineItems.map((li) => ({ system: "odoo" as const, action: "create", model: "sale.order.line", summary: `product line ${li.title} ×${li.quantity} @ ${li.price}` })),
  ];
  if (settings.autoConfirm) planned.push({ system: "odoo", action: ORDER_CONFIRM_METHOD, model: "sale.order", summary: "Confirm sale order (action_confirm)" });
  if (settings.autoInvoice) {
    planned.push({ system: "odoo", action: "action_create_invoices", model: "sale.order", summary: "Create invoice: try action_create_invoices → _create_invoices → account.move; verified Odoo16-19 `_create_invoices` private/remote-blocked" });
    planned.push({ system: "odoo", action: INVOICE_POST_METHOD, model: "account.move", summary: "Post invoice (action_post)" });
    if (settings.autoRegisterPayment) planned.push({ system: "odoo", action: PAYMENT_CREATE_METHOD, model: PAYMENT_REGISTER_MODEL, summary: "Register payment (account.payment.register)" });
  }
  return planned;
}

async function call(ctx: HandlerContext, model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>): Promise<unknown> {
  if (!ctx.odoo.callMethod) throw new Error(`E_ODOO_RPC: callMethod unavailable for ${model}.${method}`);
  return ctx.odoo.callMethod(model, method, args, kwargs);
}

/** W2/W4 minimal partner resolution: link→email→create. */
async function resolvePartnerId(ctx: HandlerContext, order: ShopifyOrderView): Promise<number> {
  if (order.email) {
    const found = await ctx.odoo.searchRead("res.partner", [["email", "=", order.email]], ["id"], 1);
    const id = found[0]?.["id"];
    if (typeof id === "number") return id;
  }
  const name = order.customerName ?? order.email ?? order.name;
  const created = await ctx.odoo.create("res.partner", { name, email: order.email ?? false, customer_rank: 1 });
  return created;
}

/** R6: resolve Odoo `account.tax` ids via TaxMapping; empty if none. */
function taxIdsFor(order: ShopifyOrderView, ctx: HandlerContext): number[] {
  const names = new Set(order.taxNames ?? []);
  const maps = ctx.mappings?.tax ?? [];
  const ids = new Set<number>();
  for (const m of maps) {
    if (!m.enabled) continue;
    // no tax name on order → apply shop-wide mapped taxes
    if (names.size === 0 || names.has(m.shopifyTaxName)) ids.add(m.odooTaxId);
  }
  return [...ids];
}

/** SKU→product.product; null if unmapped. */
async function resolveProductId(ctx: HandlerContext, sku: string | null): Promise<number | null> {
  if (!sku) return null;
  const found = await ctx.odoo.searchRead("product.product", [["default_code", "=", sku]], ["id"], 1);
  const id = found[0]?.["id"];
  return typeof id === "number" ? id : null;
}

/** Invoice creation — version-aware + honest. Verified Odoo16-19: `action_create_invoices` absent; `_create_invoices` remotely blocked. */
async function createInvoice(ctx: HandlerContext, orderId: number, orderName: string, partnerId: number): Promise<number[]> {
  // 1) try public action_create_invoices (newer/forks)
  try {
    const r = await call(ctx, "sale.order", "action_create_invoices", [[orderId]]);
    const ids = asIds(r);
    if (ids.length) return ids;
  } catch { /* not present */ }
  // 2) try _create_invoices (Odoo16-19 sale.order; externally blocked in core, but try)
  try {
    const r = await call(ctx, "sale.order", ORDER_INVOICE_METHOD, [[orderId]]);
    const ids = asIds(r);
    if (ids.length) return ids;
  } catch { /* private/remotely blocked */ }
  // 3) fallback: create account.move out_invoice from order lines + post is caller's job
  const order = (await ctx.odoo.searchRead("sale.order", [["id", "=", orderId]], ["amount_total", "currency_id"], 1))[0];
  const total = typeof order?.["amount_total"] === "number" ? order["amount_total"] : 0;
  const income = (await ctx.odoo.searchRead("account.account", [["account_type", "in", ["income", "income_other"]]], ["id"], 1))[0]?.["id"];
  if (typeof income !== "number") throw new Error("E_ODOO_MODULE_MISSING: no income account / chart of accounts; cannot create invoice (Odoo accounting not configured)");
  const moveId = await ctx.odoo.create("account.move", {
    move_type: "out_invoice",
    partner_id: partnerId,
    invoice_origin: orderName,
    invoice_line_ids: [[0, 0, { name: orderName, quantity: 1, price_unit: total, account_id: income }]],
  });
  return [moveId];
}

function asIds(r: unknown): number[] {
  if (Array.isArray(r)) return r.filter((x): x is number => typeof x === "number");
  if (typeof r === "number") return [r];
  return [];
}

async function registerPayment(ctx: HandlerContext, invoiceId: number, amount: number, _shopId: string, gateway?: string | null): Promise<boolean> {
  // R6: PaymentMapping (gateway→journal); fall back to first bank journal.
  const pmaps = ctx.mappings?.payment ?? [];
  const pm = pmaps.find((m) => m.enabled && (gateway == null || m.gateway === gateway)) ?? pmaps.find((m) => m.enabled);
  const mapped = pm?.odooJournalId;
  const journal = typeof mapped === "number" ? mapped : (await ctx.odoo.searchRead("account.journal", [["type", "=", "bank"]], ["id"], 1))[0]?.["id"];
  if (typeof journal !== "number") throw new Error("E_MAPPING_JOURNAL: no bank journal mapped; cannot register payment (journal map)");
  const regId = await ctx.odoo.create(PAYMENT_REGISTER_MODEL, { amount, journal_id: journal }, {
    context: { active_model: "account.move", active_ids: [invoiceId], active_id: invoiceId },
  });
  await call(ctx, PAYMENT_REGISTER_MODEL, PAYMENT_CREATE_METHOD, [[regId]]);
  return true;
}

export const orderHandler: EntitySyncHandler<OrderSyncPayload> = {
  entityType: "order",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.order;
    if (!settings.enabled || settings.direction === "disabled") {
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "order sync disabled" };
    }
    if (payload.direction !== "shopify_to_odoo") {
      return { ok: false, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, errors: ["MVP order handler is shopify_to_odoo only"] };
    }
    // R6: honor triggerOn=paid.
    if (settings.triggerOn === "paid" && payload.paid === false) {
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "triggerOn=paid but order not paid" };
    }

    const planned = planOrderWrites(payload, settings);
    if (!payload.shopifyOrder || planned.length === 0) {
      return { ok: false, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, errors: ["Missing shopifyOrder"] };
    }

    if (ctx.dryRun) {
      ctx.log("info", "order dry-run incl invoice path", { invoice: settings.autoInvoice, payment: settings.autoRegisterPayment, lines: payload.shopifyOrder.lineItems.length });
      return { ok: true, entityType: "order", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    const order = payload.shopifyOrder;
    let writesApplied = 0;

    // W2 partner
    const partnerId = await resolvePartnerId(ctx, order);
    // sale.order header
    const orderId = await ctx.odoo.create("sale.order", saleOrderFromShopify(order, partnerId, carrierIdFor(order, ctx)));
    writesApplied += 1;

    // R6: real product lines + tax; + shipping + discount via mappings (no placeholders).
    const taxIds = taxIdsFor(order, ctx);
    const taxWrite = taxIds.length ? { tax_ids: [[6, 0, taxIds]] } : {};
    const service = payload.serviceProducts ?? {};
    for (const li of order.lineItems) {
      const productId = await resolveProductId(ctx, li.sku);
      await ctx.odoo.create("sale.order.line", {
        order_id: orderId,
        name: li.title,
        product_uom_qty: li.quantity || 1,
        price_unit: Number.parseFloat(li.price) || 0,
        ...(productId != null ? { product_id: productId } : {}),
        ...taxWrite,
      });
      writesApplied += 1;
    }
    // shipping
    const shippingAmount = Number.parseFloat(order.totalShipping ?? "0") || 0;
    if (shippingAmount > 0) {
      await ctx.odoo.create("sale.order.line", {
        order_id: orderId,
        name: order.shippingTitle ?? "Shipping",
        product_uom_qty: 1,
        price_unit: shippingAmount,
        ...(service.shipping != null ? { product_id: service.shipping } : {}),
        ...taxWrite,
      });
      writesApplied += 1;
    }
    // discount
    const discountAmount = Number.parseFloat(order.totalDiscount ?? "0") || 0;
    if (discountAmount > 0) {
      await ctx.odoo.create("sale.order.line", {
        order_id: orderId,
        name: "Discount",
        product_uom_qty: 1,
        price_unit: -discountAmount,
        ...(service.discount != null ? { product_id: service.discount } : {}),
      });
      writesApplied += 1;
    }

    // W4: confirm → invoice → post → payment
    if (settings.autoConfirm) { await call(ctx, "sale.order", ORDER_CONFIRM_METHOD, [[orderId]]); writesApplied += 1; }
    if (settings.autoInvoice) {
      const invoiceIds = await createInvoice(ctx, orderId, order.name, partnerId);
      for (const invId of invoiceIds) { await call(ctx, "account.move", INVOICE_POST_METHOD, [[invId]]); writesApplied += 1; }
      if (settings.autoRegisterPayment) {
        const amount = Number.parseFloat(order.totalPrice) || 0;
        for (const invId of invoiceIds) { await registerPayment(ctx, invId, amount, ctx.shopId, order.gateway ?? null); writesApplied += 1; }
      }
    }

    return { ok: true, entityType: "order", dryRun: false, writesPlanned: planned, writesApplied };
  },
};

export function shopifyViewFromOdooOrder(order: OdooRecord, lines: OdooRecord[] = []): ShopifyOrderView {
  return odooOrderToShopifyOrder(order, lines);
}

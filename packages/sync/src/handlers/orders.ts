import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { odooOrderToShopifyOrder, type ShopifyOrderView } from "../mapping.js";
import { evaluateRules, type RuleAction } from "../rules/engine.js";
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
  /** Wave B1: create | update | paid | cancel | fulfill_note */
  operation?: "create" | "update" | "paid" | "cancel" | "fulfill_note";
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

function saleOrderFromShopify(order: ShopifyOrderView, partnerId: number, carrierId?: number, extra: OdooRecord = {}): OdooRecord {
  const baseNote = order.note ?? false;
  const extraNote = typeof extra["note"] === "string" ? extra["note"] : "";
  const note = extraNote ? `${baseNote ? `${baseNote} ` : ""}${extraNote}` : baseNote; // add_tag merges, never clobbers order note
  return {
    name: order.name,
    partner_id: partnerId,
    client_order_ref: order.name, // Odoo-side recovery + idempotent matching (B2)
    ...(carrierId != null ? { carrier_id: carrierId } : {}),
    ...extra,
    note, // after ...extra so rule note merges instead of clobbering order note
    // amount_total intentionally NOT set — Odoo computes from lines.
  };
}

/** Wave E2: fields contributed by matched rules (set_* actions). */
export interface OrderRuleEffects {
  skip: boolean;
  hold: boolean;
  skipReason?: string;
  orderExtra: OdooRecord; // warehouse_id/team_id/user_id/fiscal_position_id
  journalId?: number;
  tags: string[];
}

/** Evaluate per-shop order rules; honor skip/hold + set_* actions. */
export function applyOrderRules(ctx: HandlerContext, order: ShopifyOrderView | undefined, payload: unknown): OrderRuleEffects {
  const effects: OrderRuleEffects = { skip: false, hold: false, orderExtra: {}, tags: [] };
  const rules = ctx.rules ?? [];
  if (rules.length === 0) return effects;
  const data = order ?? payload;
  const actions: RuleAction[] = evaluateRules(rules, data);
  for (const a of actions) {
    switch (a.type) {
      case "skip": effects.skip = true; effects.skipReason = "rule: skip"; break;
      case "hold": effects.hold = true; effects.skipReason = "rule: hold"; break;
      case "sync": break;
      case "set_warehouse": effects.orderExtra["warehouse_id"] = a.warehouseId; break;
      case "set_team": effects.orderExtra["team_id"] = a.teamId; break;
      case "set_salesperson": effects.orderExtra["user_id"] = a.userId; break;
      case "set_fiscal_position": effects.orderExtra["fiscal_position_id"] = a.fiscalPositionId; break;
      case "set_journal": effects.journalId = a.journalId; break;
      case "add_tag": effects.tags.push(a.tag); break;
    }
  }
  if (effects.tags.length > 0) effects.orderExtra["note"] = effects.tags.map((t) => `#${t}`).join(" ");
  return effects;
}

/** R6: Odoo carrier via ShippingMapping (shopifyShippingHandle ↔ shipping title). */
function carrierIdFor(order: ShopifyOrderView, ctx: HandlerContext): number | undefined {
  const maps = ctx.mappings?.shipping ?? [];
  const handle = order.shippingTitle ?? "";
  const m = maps.find((x) => x.enabled && x.shopifyShippingHandle === handle);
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
  // B3 idempotent: reuse an already-created invoice for this order; never double-invoice.
  const prior = await ctx.odoo.searchRead("account.move", [["invoice_origin", "=", orderName], ["move_type", "=", "out_invoice"]], ["id", "state"], 1);
  if (typeof prior[0]?.["id"] === "number") return [prior[0]!["id"] as number];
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
  // Re-check: a step may have applied server-side before erroring — never double-invoice.
  const after = await ctx.odoo.searchRead("account.move", [["invoice_origin", "=", orderName], ["move_type", "=", "out_invoice"]], ["id", "state"], 1);
  if (typeof after[0]?.["id"] === "number") return [after[0]!["id"] as number];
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

async function registerPayment(ctx: HandlerContext, invoiceId: number, amount: number, _shopId: string, gateway?: string | null, journalOverride?: number): Promise<boolean> {
  // B3 idempotent: already-paid invoice → skip.
  const inv = (await ctx.odoo.searchRead("account.move", [["id", "=", invoiceId]], ["payment_state", "amount_residual"], 1))[0];
  if (inv?.["payment_state"] === "paid" || inv?.["payment_state"] === "in_payment") return true;
  // Pay what is actually owed, not the Shopify order total (tax/rounding/invoice-total can differ).
  const amountToPay = typeof inv?.["amount_residual"] === "number" ? inv["amount_residual"] : amount;
  // Wave E2 set_journal rule wins; else PaymentMapping (gateway→journal); fall back to first bank journal.
  if (typeof journalOverride === "number") {
    const regId = await ctx.odoo.create(PAYMENT_REGISTER_MODEL, { amount: amountToPay, journal_id: journalOverride }, { context: { active_model: "account.move", active_ids: [invoiceId], active_id: invoiceId } });
    await call(ctx, PAYMENT_REGISTER_MODEL, PAYMENT_CREATE_METHOD, [[regId]]);
    return true;
  }
  // R6: PaymentMapping (gateway→journal); fall back to first bank journal.
  const pmaps = ctx.mappings?.payment ?? [];
  const pm = pmaps.find((m) => m.enabled && (gateway == null || m.gateway === gateway)) ?? pmaps.find((m) => m.enabled);
  const mapped = pm?.odooJournalId;
  const journal = typeof mapped === "number" ? mapped : (await ctx.odoo.searchRead("account.journal", [["type", "=", "bank"]], ["id"], 1))[0]?.["id"];
  if (typeof journal !== "number") throw new Error("E_MAPPING_JOURNAL: no bank journal mapped; cannot register payment (journal map)");
  const regId = await ctx.odoo.create(PAYMENT_REGISTER_MODEL, { amount: amountToPay, journal_id: journal }, {
    context: { active_model: "account.move", active_ids: [invoiceId], active_id: invoiceId },
  });
  await call(ctx, PAYMENT_REGISTER_MODEL, PAYMENT_CREATE_METHOD, [[regId]]);
  return true;
}

/** Skip action_post when invoice already posted (webhook retries / duplicate jobs). */
async function postInvoiceIfDraft(ctx: HandlerContext, invoiceId: number): Promise<boolean> {
  const inv = (await ctx.odoo.searchRead("account.move", [["id", "=", invoiceId]], ["state"], 1))[0];
  const state = inv?.["state"];
  if (state === "posted") return false;
  await call(ctx, "account.move", INVOICE_POST_METHOD, [[invoiceId]]);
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
    // R6: honor triggerOn=paid. B1: orders/cancelled → cancel always reaches the cancel path (cancel-before-delivery).
    if (settings.triggerOn === "paid" && payload.paid === false && payload.operation !== "cancel") {
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "triggerOn=paid but order not paid" };
    }

    // Wave E2: apply per-shop order rules (skip/hold/set_*). 
    const ruleEffects = applyOrderRules(ctx, payload.shopifyOrder, payload);
    if (ruleEffects.skip || ruleEffects.hold) {
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: ruleEffects.skipReason ?? "rule" };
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
    const operation = payload.operation ?? "create";

    // B1: orders/fulfilled does NOT create a SO; optional no-op / fulfillment reconcile.
    if (operation === "fulfill_note") {
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "orders/fulfilled: no SO create" };
    }

    // B2: find existing sale.order (client_order_ref); NEVER create when a link exists.
    const ref = order.name;
    const existing = await ctx.odoo.searchRead("sale.order", [["client_order_ref", "=", ref]], ["id"], 1);
    const existingId = typeof existing[0]?.["id"] === "number" ? (existing[0]!["id"] as number) : null;

    // B2 cancel path: cancel existing SO if not delivered; nothing to cancel → skip.
    if (operation === "cancel") {
      if (existingId == null) return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "cancel: no existing sale.order" };
      // cancel-before-delivery → cancel SO; already fully delivered → credit/return path (refund credit note), don't cancel.
      const so = (await ctx.odoo.searchRead("sale.order", [["id", "=", existingId]], ["delivery_status", "state"], 1))[0];
      if (so?.["delivery_status"] === "full") {
        return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "cancel after delivery: use refund credit-note/return path (not cancelling delivered order)" };
      }
      await call(ctx, "sale.order", "action_cancel", [[existingId]]);
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 1, odooId: String(existingId), odooModel: "sale.order" };
    }

    // W2 partner (after cancel path so cancel-before-delivery never creates a partner).
    const partnerId = await resolvePartnerId(ctx, order);

    let orderId: number;
    let created = false;
    if (existingId != null) {
      orderId = existingId; // idempotent: no duplicate sale.order
    } else {
      orderId = await ctx.odoo.create("sale.order", saleOrderFromShopify(order, partnerId, carrierIdFor(order, ctx), ruleEffects.orderExtra));
      created = true;
      writesApplied += 1;
    }

    // R6: real product lines + tax; + shipping + discount via mappings (no placeholders).
    // Odoo16+ sale.order.line uses many2many field `tax_id` (not `tax_ids`); fields_get 2026-12-03.
    const taxIds = taxIdsFor(order, ctx);
    const taxWrite: OdooRecord = taxIds.length ? { tax_id: [[6, 0, taxIds]] } : {};
    const service = payload.serviceProducts ?? {};
    if (!created) {
      // B2 update: reuse SO; apply paid side-effects only (no duplicate lines).
      const orderName = order.name;
      const partnerIdFinal = partnerId;
      if (settings.autoConfirm) { await call(ctx, "sale.order", ORDER_CONFIRM_METHOD, [[orderId]]); writesApplied += 1; }
      if (settings.autoInvoice && (operation === "paid" || payload.paid)) {
        const invoiceIds = await createInvoice(ctx, orderId, orderName, partnerIdFinal);
        for (const invId of invoiceIds) {
          if (await postInvoiceIfDraft(ctx, invId)) writesApplied += 1;
        }
        if (settings.autoRegisterPayment) {
          const amount = Number.parseFloat(order.totalPrice) || 0;
          for (const invId of invoiceIds) { await registerPayment(ctx, invId, amount, ctx.shopId, order.gateway ?? null, ruleEffects.journalId); writesApplied += 1; }
        }
      }
      return { ok: true, entityType: "order", dryRun: ctx.dryRun, writesPlanned: [], writesApplied, odooId: String(orderId), odooModel: "sale.order" };
    }

    for (const li of order.lineItems) {
      const productId = await resolveProductId(ctx, li.sku);
      await ctx.odoo.create("sale.order.line", {
        order_id: orderId,
        name: li.title,
        product_uom_qty: li.quantity ?? 1,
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
      for (const invId of invoiceIds) {
        if (await postInvoiceIfDraft(ctx, invId)) writesApplied += 1;
      }
      if (settings.autoRegisterPayment) {
        const amount = Number.parseFloat(order.totalPrice) || 0;
        for (const invId of invoiceIds) { await registerPayment(ctx, invId, amount, ctx.shopId, order.gateway ?? null, ruleEffects.journalId); writesApplied += 1; }
      }
    }

    return { ok: true, entityType: "order", dryRun: false, writesPlanned: planned, writesApplied, odooId: String(orderId), odooModel: "sale.order" };
  },
};

export function shopifyViewFromOdooOrder(order: OdooRecord, lines: OdooRecord[] = []): ShopifyOrderView {
  return odooOrderToShopifyOrder(order, lines);
}

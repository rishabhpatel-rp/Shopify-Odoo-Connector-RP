import type { OdooRecord, OdooValue } from "@shopify-odoo/odoo-client";
import type { EntitySyncHandler, HandlerContext, HandlerPlannedWrite, HandlerResult } from "./types.js";

export interface RefundLineInput {
  shopifyLineItemGid?: string;
  quantity: number;
  /** Shopify RefundLineItem subtotal (total for refunded qty, shop currency) OR per-unit; see `unitPrice`. */
  amount: string;
  restock: boolean;
  odooProductId?: number;
}

export interface RefundSyncPayload {
  direction: "shopify_to_odoo";
  shopifyRefundGid?: string;
  shopifyOrderGid?: string;
  odooInvoiceId?: number;
  odooSaleOrderId?: number;
  /** cancel before delivery → cancel SO; after → credit/return flow */
  cancelMode?: "before_delivery" | "after_delivery" | "refund_only";
  lines: RefundLineInput[];
  shippingRefund?: string;
  currencyCode?: string;
}

const CREDIT_NOTE_POST_METHOD = "action_post";

/** Shopify `subtotal`/`subtotalSet` is total for refunded qty; Odoo `price_unit` is per unit. */
export function refundUnitPrice(line: RefundLineInput): number {
  const total = Number.parseFloat(line.amount) || 0;
  const qty = line.quantity > 0 ? line.quantity : 1;
  return Math.round((total / qty) * 100) / 100;
}

function toNum(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() !== "" && Number.isFinite(Number(v))) return Number(v);
  return null;
}

function many2oneId(v: unknown): number | null {
  if (Array.isArray(v)) return toNum(v[0]);
  return toNum(v);
}

/** Resolve Odoo sale.order id for the refunded order (payload → EntityLink). */
async function resolveOdooSaleOrderId(ctx: HandlerContext, payload: RefundSyncPayload): Promise<number | null> {
  if (payload.odooSaleOrderId != null) return payload.odooSaleOrderId;
  if (payload.shopifyOrderGid && ctx.resolveEntityLink) {
    const link = await ctx.resolveEntityLink("order", payload.shopifyOrderGid);
    if (link?.odooModel === "sale.order") return toNum(link.odooId);
    if (link?.odooId != null && link.odooModel == null) return toNum(link.odooId);
  }
  return null;
}

/** Resolve Odoo out_invoice id to reverse (payload → sale.order.invoice_ids). */
async function resolveOdooInvoiceId(ctx: HandlerContext, payload: RefundSyncPayload, saleOrderId: number | null): Promise<number | null> {
  if (payload.odooInvoiceId != null) return payload.odooInvoiceId;
  if (saleOrderId != null) {
    const rows = await ctx.odoo.searchRead("sale.order", [["id", "=", saleOrderId]], ["invoice_ids"], 1);
    const ids = rows[0]?.["invoice_ids"];
    if (Array.isArray(ids) && ids.length > 0) return toNum(ids[0]);
  }
  if (payload.shopifyOrderGid && ctx.resolveEntityLink) {
    // Some deployments link invoices directly to the order GID.
    const invLink = await ctx.resolveEntityLink("order", payload.shopifyOrderGid);
    if (invLink?.odooModel === "account.move") return toNum(invLink.odooId);
  }
  return null;
}

/** partner for the credit note: sale.order.partner_id when known. */
async function resolvePartnerId(ctx: HandlerContext, saleOrderId: number | null): Promise<number | null> {
  if (saleOrderId == null) return null;
  const rows = await ctx.odoo.searchRead("sale.order", [["id", "=", saleOrderId]], ["partner_id"], 1);
  return many2oneId(rows[0]?.["partner_id"]);
}

async function resolveSaleJournalId(ctx: HandlerContext): Promise<number | null> {
  const rows = await ctx.odoo.searchRead("account.journal", [["type", "=", "sale"]], ["id"], 1);
  return toNum(rows[0]?.["id"]);
}

function planRefundWrites(payload: RefundSyncPayload, invoiceId: number | null, saleOrderId: number | null = payload.odooSaleOrderId ?? null): HandlerPlannedWrite[] {
  const planned: HandlerPlannedWrite[] = [];
  if (payload.cancelMode === "before_delivery" && saleOrderId != null) {
    planned.push({
      system: "odoo",
      action: "action_cancel",
      model: "sale.order",
      summary: `Cancel sale.order ${saleOrderId} (pre-delivery)`,
    });
    return planned;
  }
  planned.push({
    system: "odoo",
    action: "create",
    model: "account.move",
    summary: `Credit note (out_refund) for refund ${payload.shopifyRefundGid ?? "unknown"}${invoiceId != null ? ` reversing account.move ${invoiceId}` : ""}`,
  });
  for (const line of payload.lines) {
    planned.push({
      system: "odoo",
      action: "create",
      model: "account.move.line",
      summary: `Refund line qty=${line.quantity} amount=${line.amount} unit=${refundUnitPrice(line)} restock=${line.restock}`,
    });
    if (line.restock) {
      planned.push({
        system: "odoo",
        action: "create",
        model: "stock.return.picking",
        summary: "Return picking for restock=true",
      });
    }
  }
  if (payload.shippingRefund) {
    planned.push({
      system: "odoo",
      action: "create",
      model: "account.move.line",
      summary: `Shipping refund ${payload.shippingRefund}`,
    });
  }
  planned.push({ system: "odoo", action: CREDIT_NOTE_POST_METHOD, model: "account.move", summary: "Post credit note (best-effort)" });
  return planned;
}

async function resolveCurrencyId(ctx: HandlerContext, currencyCode: string | undefined): Promise<number | null> {
  if (!currencyCode) return null;
  const rows = await ctx.odoo.searchRead("res.currency", [["name", "=", currencyCode]], ["id"], 1);
  return toNum(rows[0]?.["id"]);
}

/** One `account.move` create; lines nested as `invoice_line_ids` (Odoo recomputes totals/taxes). */
function creditNoteValues(
  payload: RefundSyncPayload,
  resolved: { invoiceId: number | null; saleOrderId: number | null; partnerId: number | null; journalId: number | null; currencyId: number | null },
): OdooRecord {
  const invoiceLineIds: OdooValue[][] = payload.lines.map((line) => [
    0,
    0,
    {
      name: line.shopifyLineItemGid ? `Shopify refund ${line.shopifyLineItemGid}` : "Shopify refund",
      quantity: line.quantity,
      price_unit: refundUnitPrice(line),
      ...(line.odooProductId != null ? { product_id: line.odooProductId } : {}),
    },
  ]);
  const shipping = Number.parseFloat(payload.shippingRefund ?? "0") || 0;
  if (shipping > 0) {
    invoiceLineIds.push([0, 0, { name: "Shipping refund", quantity: 1, price_unit: shipping }]);
  }
  return {
    move_type: "out_refund",
    ref: payload.shopifyRefundGid ?? false,
    invoice_origin: payload.shopifyOrderGid ?? false,
    ...(resolved.invoiceId != null ? { reversed_entry_id: resolved.invoiceId } : {}),
    ...(resolved.partnerId != null ? { partner_id: resolved.partnerId } : {}),
    ...(resolved.journalId != null ? { journal_id: resolved.journalId } : {}),
    ...(resolved.currencyId != null ? { currency_id: resolved.currencyId } : {}),
    invoice_line_ids: invoiceLineIds,
  };
}

export const refundHandler: EntitySyncHandler<RefundSyncPayload> = {
  entityType: "refund",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.refund;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "refund",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "refund sync disabled",
      };
    }

    if (payload.direction !== "shopify_to_odoo") {
      return {
        ok: false,
        entityType: "refund",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Refund handler is shopify_to_odoo only"],
      };
    }

    // cancel-before-delivery: cancel SO, never create a credit note.
    if (payload.cancelMode === "before_delivery") {
      const saleOrderId = await resolveOdooSaleOrderId(ctx, payload);
      if (saleOrderId == null) {
        return { ok: true, entityType: "refund", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "cancel before delivery: no linked sale.order to cancel" };
      }
      const planned = planRefundWrites(payload, null, saleOrderId);
      if (ctx.dryRun) return { ok: true, entityType: "refund", dryRun: true, writesPlanned: planned, writesApplied: 0 };
      await cancelSaleOrder(ctx, saleOrderId);
      return { ok: true, entityType: "refund", dryRun: false, writesPlanned: planned, writesApplied: 1 };
    }

    if (!payload.lines.length) {
      return {
        ok: false,
        entityType: "refund",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Refund requires lines or cancelMode=before_delivery"],
      };
    }

    // Resolve Odoo links BEFORE credit note (Wave C1): EntityLink on order → sale.order/invoice.
    const saleOrderId = await resolveOdooSaleOrderId(ctx, payload);
    const invoiceId = await resolveOdooInvoiceId(ctx, payload, saleOrderId);
    const partnerId = await resolvePartnerId(ctx, saleOrderId);
    const journalId = await resolveSaleJournalId(ctx);

    // cancelMode=before_delivery handled above; after_delivery → credit/return path below.
    const planned = planRefundWrites(payload, invoiceId, saleOrderId);
    if (ctx.dryRun) {
      ctx.log("info", "refund dry-run", { cancelMode: payload.cancelMode, planned: planned.length, invoiceId });
      return { ok: true, entityType: "refund", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    let writesApplied = 0;
    const currencyId = await resolveCurrencyId(ctx, payload.currencyCode);
    const moveId = await ctx.odoo.create("account.move", creditNoteValues(payload, { invoiceId, saleOrderId, partnerId, journalId, currencyId }));
    writesApplied += 1;

    // Post the credit note (best-effort; draft remains if Odoo rejects posting, e.g. missing account mapping).
    if (ctx.odoo.callMethod) {
      try {
        await ctx.odoo.callMethod("account.move", CREDIT_NOTE_POST_METHOD, [[moveId]]);
        writesApplied += 1;
      } catch (err) {
        ctx.log("warn", "credit note left in draft (action_post failed)", { moveId, error: err instanceof Error ? err.message : String(err) });
      }
    }

    // Restock → return picking when setting on (per line).
    if (settings.createReturnPicking) {
      for (const line of payload.lines) {
        if (!line.restock) continue;
        if (line.odooProductId == null) {
          // stock.return.picking.line requires product_id; honest skip when product isn't linked to Odoo.
          ctx.log("warn", "restock line skipped: no Odoo product link", { shopifyLineItemGid: line.shopifyLineItemGid ?? null });
          continue;
        }
        await ctx.odoo.create("stock.return.picking", {
          product_return_moves: [[0, 0, { product_id: line.odooProductId, quantity: line.quantity, to_refund: false }]],
        });
        writesApplied += 1;
      }
    }

    return { ok: true, entityType: "refund", dryRun: false, writesPlanned: planned, writesApplied };
  },
};

async function cancelSaleOrder(ctx: HandlerContext, saleOrderId: number): Promise<void> {
  if (ctx.odoo.callMethod) {
    await ctx.odoo.callMethod("sale.order", "action_cancel", [[saleOrderId]]);
    return;
  }
  // Back-compat for ports without callMethod.
  await ctx.odoo.write("sale.order", [saleOrderId], { state: "cancel" });
}

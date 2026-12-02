import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { EntitySyncHandler, HandlerPlannedWrite, HandlerResult } from "./types.js";

export interface RefundLineInput {
  shopifyLineItemGid?: string;
  quantity: number;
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

function planRefundWrites(payload: RefundSyncPayload): HandlerPlannedWrite[] {
  const planned: HandlerPlannedWrite[] = [];
  if (payload.cancelMode === "before_delivery" && payload.odooSaleOrderId) {
    planned.push({
      system: "odoo",
      action: "action_cancel",
      model: "sale.order",
      summary: `Cancel sale.order ${payload.odooSaleOrderId} (pre-delivery)`,
    });
    return planned;
  }
  planned.push({
    system: "odoo",
    action: "create",
    model: "account.move",
    summary: `Credit note (out_refund) for refund ${payload.shopifyRefundGid ?? "unknown"}`,
  });
  for (const line of payload.lines) {
    planned.push({
      system: "odoo",
      action: "create",
      model: "account.move.line",
      summary: `Refund line qty=${line.quantity} amount=${line.amount} restock=${line.restock}`,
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
  return planned;
}

function creditNoteValues(payload: RefundSyncPayload): OdooRecord {
  return {
    move_type: "out_refund",
    ref: payload.shopifyRefundGid ?? false,
    invoice_origin: payload.shopifyOrderGid ?? false,
    reversed_entry_id: payload.odooInvoiceId ?? false,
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

    if (!payload.lines.length && payload.cancelMode !== "before_delivery") {
      return {
        ok: false,
        entityType: "refund",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Refund requires lines or cancelMode=before_delivery"],
      };
    }

    const planned = planRefundWrites(payload);
    if (ctx.dryRun) {
      ctx.log("info", "refund dry-run", { cancelMode: payload.cancelMode, planned: planned.length });
      return { ok: true, entityType: "refund", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    let writesApplied = 0;
    if (payload.cancelMode === "before_delivery" && payload.odooSaleOrderId) {
      await ctx.odoo.write("sale.order", [payload.odooSaleOrderId], { state: "cancel" });
      writesApplied += 1;
    } else {
      const moveId = await ctx.odoo.create("account.move", creditNoteValues(payload));
      writesApplied += 1;
      for (const line of payload.lines) {
        await ctx.odoo.create("account.move.line", {
          move_id: moveId,
          quantity: line.quantity,
          price_unit: Number.parseFloat(line.amount) || 0,
          product_id: line.odooProductId ?? false,
        });
        writesApplied += 1;
        if (line.restock && settings.createReturnPicking) {
          await ctx.odoo.create("stock.return.picking", {
            product_return_moves: [[0, 0, { product_id: line.odooProductId ?? false, quantity: line.quantity }]],
          });
          writesApplied += 1;
        }
      }
    }

    return { ok: true, entityType: "refund", dryRun: false, writesPlanned: planned, writesApplied };
  },
};

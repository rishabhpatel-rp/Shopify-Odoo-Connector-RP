import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { journalBalanced } from "../currency.js";
import type { EntitySyncHandler, HandlerPlannedWrite, HandlerResult } from "./types.js";

/** Subset of ShopifyPaymentsPayout + balance transactions (Admin API). */
export interface PayoutBalanceLine {
  type: "charge" | "refund" | "fee" | "adjustment" | "transfer" | "other";
  amount: string;
  currencyCode: string;
  shopifyBalanceTransactionGid?: string;
}

export interface PayoutSyncPayload {
  direction: "shopify_to_odoo";
  shopifyPayoutGid: string;
  status?: string;
  issuedAt?: string;
  netAmount: string;
  currencyCode: string;
  lines: PayoutBalanceLine[];
  /** Mapped journal IDs from JournalMapping. */
  journals?: {
    bank?: number;
    clearing?: number;
    fees?: number;
    refunds?: number;
  };
}

export function buildPayoutJournalLines(payload: PayoutSyncPayload): Array<{ debit: number; credit: number; name: string }> {
  const net = Math.abs(Number.parseFloat(payload.netAmount) || 0);
  const feeTotal = payload.lines
    .filter((l) => l.type === "fee")
    .reduce((s, l) => s + Math.abs(Number.parseFloat(l.amount) || 0), 0);
  const refundTotal = payload.lines
    .filter((l) => l.type === "refund")
    .reduce((s, l) => s + Math.abs(Number.parseFloat(l.amount) || 0), 0);

  const lines: Array<{ debit: number; credit: number; name: string }> = [
    { debit: net + feeTotal + refundTotal, credit: 0, name: "Shopify clearing" },
    { debit: 0, credit: net, name: "Bank / payout" },
  ];
  if (feeTotal > 0) lines.push({ debit: 0, credit: feeTotal, name: "Shopify fees" });
  if (refundTotal > 0) lines.push({ debit: 0, credit: refundTotal, name: "Shopify refunds" });
  return lines;
}

function planPayoutWrites(payload: PayoutSyncPayload): HandlerPlannedWrite[] {
  return [
    {
      system: "odoo",
      action: "create",
      model: "account.move",
      summary: `Payout journal entry for ${payload.shopifyPayoutGid}`,
    },
    ...buildPayoutJournalLines(payload).map((l) => ({
      system: "odoo" as const,
      action: "create",
      model: "account.move.line",
      summary: `${l.name} D=${l.debit} C=${l.credit}`,
    })),
  ];
}

function moveValues(payload: PayoutSyncPayload): OdooRecord {
  return {
    move_type: "entry",
    ref: payload.shopifyPayoutGid,
    date: payload.issuedAt?.slice(0, 10) ?? false,
    journal_id: payload.journals?.clearing ?? false,
  };
}

export const payoutHandler: EntitySyncHandler<PayoutSyncPayload> = {
  entityType: "payout",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.payout;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "payout",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "payout sync disabled",
      };
    }

    if (!payload.shopifyPayoutGid) {
      return {
        ok: false,
        entityType: "payout",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Missing shopifyPayoutGid"],
      };
    }

    const journalLines = buildPayoutJournalLines(payload);
    if (!journalBalanced(journalLines)) {
      return {
        ok: false,
        entityType: "payout",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["E_MAPPING_JOURNAL: payout journal lines do not balance"],
      };
    }

    const planned = planPayoutWrites(payload);
    if (ctx.dryRun) {
      ctx.log("info", "payout dry-run balanced journal", { gid: payload.shopifyPayoutGid, lines: journalLines.length });
      return { ok: true, entityType: "payout", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    // Idempotency: skip if EntityLink already exists would be JobRunner's job; handler checks by ref.
    const existing = await ctx.odoo.searchRead(
      "account.move",
      [["ref", "=", payload.shopifyPayoutGid]],
      ["id"],
      1,
    );
    if (existing.length > 0) {
      return {
        ok: true,
        entityType: "payout",
        dryRun: false,
        writesPlanned: planned,
        writesApplied: 0,
        skipped: true,
        skipReason: "payout already posted (idempotent by payout GID)",
      };
    }

    let writesApplied = 0;
    const moveId = await ctx.odoo.create("account.move", moveValues(payload));
    writesApplied += 1;
    for (const line of journalLines) {
      await ctx.odoo.create("account.move.line", {
        move_id: moveId,
        name: line.name,
        debit: line.debit,
        credit: line.credit,
      });
      writesApplied += 1;
    }

    return { ok: true, entityType: "payout", dryRun: false, writesPlanned: planned, writesApplied };
  },
};

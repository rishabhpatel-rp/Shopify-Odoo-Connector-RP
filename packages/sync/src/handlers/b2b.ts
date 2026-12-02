import { plusGateError, requiresPlus, type ShopPlanInfo } from "@shopify-odoo/shopify-client";
import type { EntitySyncHandler, HandlerResult } from "./types.js";

export interface B2BCompanySyncPayload {
  direction: "shopify_to_odoo";
  companyGid: string;
  name: string;
  externalId?: string | null;
  /** From Shop.shopifyPlan / shop.plan — required for Plus gate. */
  shopPlan?: ShopPlanInfo | null;
}

const COMPANIES_QUERY = `#graphql
query Companies($first: Int!) {
  companies(first: $first) {
    nodes { id name externalId }
  }
}`;

export const b2bHandler: EntitySyncHandler<B2BCompanySyncPayload> = {
  entityType: "b2b_company",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.b2b;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "b2b_company",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "b2b sync disabled",
      };
    }

    if (!requiresPlus(payload.shopPlan, "b2b_companies")) {
      const err = plusGateError("b2b_companies");
      return {
        ok: false,
        entityType: "b2b_company",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: [`${err.code}: ${err.message}`],
      };
    }

    const planned = [
      {
        system: "odoo" as const,
        action: "create",
        model: "res.partner",
        summary: `B2B company ${payload.name} → res.partner is_company`,
      },
    ];

    if (ctx.dryRun) {
      ctx.log("info", "b2b dry-run", { companyGid: payload.companyGid });
      return { ok: true, entityType: "b2b_company", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    const partnerId = await ctx.odoo.create("res.partner", {
      name: payload.name,
      is_company: true,
      ref: payload.externalId ?? payload.companyGid,
    });

    return {
      ok: true,
      entityType: "b2b_company",
      dryRun: false,
      writesPlanned: planned,
      writesApplied: 1,
      ownershipHash: `partner:${partnerId}`,
    };
  },
};

/** Read helper — companies query (validated Admin API 2026-10). */
export function companiesQuery(): string {
  return COMPANIES_QUERY;
}

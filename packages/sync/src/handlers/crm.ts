import type { EntitySyncHandler, HandlerResult } from "./types.js";

export interface AbandonedCheckoutSyncPayload {
  direction: "shopify_to_odoo";
  checkoutToken: string;
  email?: string | null;
  recoveryUrl?: string | null;
  totalPrice?: string;
  currencyCode?: string;
  lineTitles?: string[];
  marketingConsent?: boolean;
  converted?: boolean;
}

export const crmHandler: EntitySyncHandler<AbandonedCheckoutSyncPayload> = {
  entityType: "crm_lead",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.crm;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "crm_lead",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "crm sync disabled",
      };
    }

    if (!payload.checkoutToken) {
      return {
        ok: false,
        entityType: "crm_lead",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Missing checkoutToken"],
      };
    }

    if (settings.requireConsent && payload.marketingConsent === false) {
      return {
        ok: true,
        entityType: "crm_lead",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "marketing consent denied",
      };
    }

    const planned = [
      {
        system: "odoo" as const,
        action: payload.converted ? "write" : "create",
        model: "crm.lead",
        summary: payload.converted
          ? `Close lead for checkout ${payload.checkoutToken}`
          : `Create crm.lead for abandoned checkout ${payload.checkoutToken}`,
      },
    ];

    if (ctx.dryRun) {
      return { ok: true, entityType: "crm_lead", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    const existing = await ctx.odoo.searchRead(
      "crm.lead",
      [["description", "ilike", payload.checkoutToken]],
      ["id"],
      1,
    );

    if (payload.converted) {
      if (existing[0] && typeof existing[0]["id"] === "number") {
        await ctx.odoo.write("crm.lead", [existing[0]["id"] as number], {
          probability: 100,
          active: false,
        });
        return { ok: true, entityType: "crm_lead", dryRun: false, writesPlanned: planned, writesApplied: 1 };
      }
      return {
        ok: true,
        entityType: "crm_lead",
        dryRun: false,
        writesPlanned: planned,
        writesApplied: 0,
        skipped: true,
        skipReason: "no lead to close",
      };
    }

    if (existing.length > 0) {
      return {
        ok: true,
        entityType: "crm_lead",
        dryRun: false,
        writesPlanned: planned,
        writesApplied: 0,
        skipped: true,
        skipReason: "lead already exists for checkout token",
      };
    }

    await ctx.odoo.create("crm.lead", {
      name: `Abandoned checkout ${payload.email ?? payload.checkoutToken}`,
      email_from: payload.email ?? false,
      description: `token=${payload.checkoutToken}; recovery=${payload.recoveryUrl ?? ""}; lines=${(payload.lineTitles ?? []).join(", ")}`,
      expected_revenue: Number.parseFloat(payload.totalPrice ?? "0") || 0,
      type: "opportunity",
    });

    return { ok: true, entityType: "crm_lead", dryRun: false, writesPlanned: planned, writesApplied: 1 };
  },
};

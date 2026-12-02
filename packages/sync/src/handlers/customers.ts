import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { odooPartnerToShopifyCustomer, type ShopifyCustomerView } from "../mapping.js";
import type { EntitySyncHandler, HandlerPlannedWrite, HandlerResult } from "./types.js";
import { CUSTOMER_CREATE_MUTATION, CUSTOMER_UPDATE_MUTATION, customerInputFromView } from "../operations.js";

export interface CustomerSyncPayload {
  direction: "odoo_to_shopify" | "shopify_to_odoo";
  odooPartner?: OdooRecord;
  shopifyCustomer?: ShopifyCustomerView;
  shopifyCustomerGid?: string;
}

function partnerFromShopify(view: ShopifyCustomerView): OdooRecord {
  const name = [view.firstName, view.lastName].filter(Boolean).join(" ").trim() || view.email || "Customer";
  return {
    name,
    email: view.email ?? false,
    phone: view.phone ?? false,
    is_company: Boolean(view.company),
    customer_rank: 1,
  };
}

function planCustomerWrites(payload: CustomerSyncPayload, unmapped: string): HandlerPlannedWrite[] {
  const planned: HandlerPlannedWrite[] = [];
  if (payload.direction === "odoo_to_shopify" && payload.odooPartner) {
    planned.push({
      system: "shopify",
      action: "customerCreate",
      model: "Customer",
      summary: `Upsert customer email=${String(payload.odooPartner["email"] ?? "")}`,
    });
  }
  if (payload.direction === "shopify_to_odoo" && payload.shopifyCustomer) {
    if (payload.shopifyCustomer.odooId == null && unmapped === "skip") {
      return [];
    }
    planned.push({
      system: "odoo",
      action: payload.shopifyCustomer.odooId == null ? "create" : "write",
      model: "res.partner",
      summary: `Partner for ${payload.shopifyCustomer.email ?? nameFromView(payload.shopifyCustomer)}`,
    });
  }
  return planned;
}

function nameFromView(view: ShopifyCustomerView): string {
  return [view.firstName, view.lastName].filter(Boolean).join(" ");
}

export const customerHandler: EntitySyncHandler<CustomerSyncPayload> = {
  entityType: "customer",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.customer;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "customer",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "customer sync disabled",
      };
    }

    const planned = planCustomerWrites(payload, settings.unmappedPolicy);
    if (planned.length === 0) {
      const unmappedSkip =
        payload.direction === "shopify_to_odoo" &&
        payload.shopifyCustomer?.odooId == null &&
        settings.unmappedPolicy === "skip";
      if (unmappedSkip) {
        return {
          ok: true,
          entityType: "customer",
          dryRun: ctx.dryRun,
          writesPlanned: [],
          writesApplied: 0,
          skipped: true,
          skipReason: "unmapped customer (skip policy)",
        };
      }
      return {
        ok: false,
        entityType: "customer",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Missing odooPartner or shopifyCustomer for direction"],
      };
    }

    if (ctx.dryRun) {
      return {
        ok: true,
        entityType: "customer",
        dryRun: true,
        writesPlanned: planned,
        writesApplied: 0,
      };
    }

    let writesApplied = 0;
    if (payload.direction === "odoo_to_shopify" && payload.odooPartner) {
      const view = odooPartnerToShopifyCustomer(payload.odooPartner);
      const existingGid = payload.shopifyCustomerGid ?? null;
      const input = customerInputFromView(view, existingGid);
      const result = await ctx.shopify.graphql<{ customerCreate?: { userErrors?: { message: string }[] }; customerUpdate?: { userErrors?: { message: string }[] } }>(
        existingGid ? CUSTOMER_UPDATE_MUTATION : CUSTOMER_CREATE_MUTATION,
        { input },
      );
      const errs = (result.data?.customerUpdate ?? result.data?.customerCreate)?.userErrors ?? [];
      if (errs.length > 0) throw new Error(`customer userErrors: ${errs.map((e) => e.message).join("; ")}`);
      writesApplied += 1;
    }
    if (payload.direction === "shopify_to_odoo" && payload.shopifyCustomer) {
      const values = partnerFromShopify(payload.shopifyCustomer);
      if (payload.shopifyCustomer.odooId != null) {
        await ctx.odoo.write("res.partner", [payload.shopifyCustomer.odooId], values);
      } else {
        await ctx.odoo.create("res.partner", values);
      }
      writesApplied += 1;
    }

    return {
      ok: true,
      entityType: "customer",
      dryRun: false,
      writesPlanned: planned,
      writesApplied,
    };
  },
};
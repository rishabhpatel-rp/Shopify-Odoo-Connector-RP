import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { EntitySyncHandler, HandlerResult } from "./types.js";
import { APP_METAFIELD_NAMESPACE } from "./metafields.js";

/** Nearest expiry exposure when Odoo `product_expiry` is installed (plan §10.4 / Phase 7). */
export const LOT_EXPIRY_METAFIELD_KEY = "nearest_lot_expiry";

export interface LotExpirySyncPayload {
  direction: "odoo_to_shopify";
  inventoryItemGid?: string;
  productVariantGid?: string;
  odooProductId: number;
  /** Pre-fetched stock.lot rows (name, expiration_date, product_id). */
  lots?: OdooRecord[];
}

export function nearestExpiryDate(lots: OdooRecord[]): string | null {
  const dates = lots
    .map((l) => (typeof l["expiration_date"] === "string" ? l["expiration_date"] : null))
    .filter((d): d is string => Boolean(d))
    .sort();
  return dates[0] ?? null;
}

export const lotHandler: EntitySyncHandler<LotExpirySyncPayload> = {
  entityType: "lot",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.lot;
    if (!settings.enabled || settings.direction === "disabled") {
      return {
        ok: true,
        entityType: "lot",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "lot/expiry sync disabled",
      };
    }

    let lots = payload.lots;
    if (!lots) {
      lots = await ctx.odoo.searchRead(
        "stock.lot",
        [["product_id", "=", payload.odooProductId]],
        ["name", "expiration_date", "product_id"],
        50,
      );
    }
    const nearest = nearestExpiryDate(lots);
    const ownerId = payload.productVariantGid ?? payload.inventoryItemGid;
    if (!ownerId) {
      return {
        ok: false,
        entityType: "lot",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        errors: ["Need productVariantGid or inventoryItemGid for metafield write"],
      };
    }

    const planned = [
      {
        system: "shopify" as const,
        action: "metafieldsSet",
        summary: `Set ${APP_METAFIELD_NAMESPACE}.${LOT_EXPIRY_METAFIELD_KEY}=${nearest ?? "null"}`,
      },
    ];

    if (!nearest) {
      return {
        ok: true,
        entityType: "lot",
        dryRun: ctx.dryRun,
        writesPlanned: [],
        writesApplied: 0,
        skipped: true,
        skipReason: "no lot expiry dates",
      };
    }

    if (ctx.dryRun) {
      return { ok: true, entityType: "lot", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    const res = await ctx.shopify.graphql(
      `#graphql
      mutation SetLotExpiry($metafields: [MetafieldsSetInput!]!) {
        metafieldsSet(metafields: $metafields) {
          metafields { id key }
          userErrors { message }
        }
      }`,
      {
        metafields: [
          {
            ownerId,
            key: LOT_EXPIRY_METAFIELD_KEY,
            type: "date",
            value: nearest.slice(0, 10),
          },
        ],
      },
    );
    if (res.userErrors.length) {
      return {
        ok: false,
        entityType: "lot",
        dryRun: false,
        writesPlanned: planned,
        writesApplied: 0,
        errors: res.userErrors.map((e) => e.message),
      };
    }
    return { ok: true, entityType: "lot", dryRun: false, writesPlanned: planned, writesApplied: 1 };
  },
};

import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { FulfillmentSyncSettings } from "../settings.js";
import type { EntitySyncHandler, HandlerPlannedWrite, HandlerResult, OdooSyncPort } from "./types.js";

/** Shopify Admin `FulfillmentInput` subset + helper `fulfillmentOrderId`. */
export interface ShopifyFulfillmentCreateInput {
  /** convenience; NOT sent as a top-level GraphQL field. */
  fulfillmentOrderId: string;
  notifyCustomer: boolean;
  trackingInfo?: {
    company?: string;
    number?: string;
    url?: string;
  };
  lineItemsByFulfillmentOrder: Array<{
    fulfillmentOrderId: string;
    fulfillmentOrderLineItems?: Array<{ id: string; quantity: number }>;
  }>;
}

export interface FulfillmentSyncPayload {
  direction: "odoo_to_shopify";
  odooPicking?: OdooRecord;
  /** Resolved fulfillment order GIDs (live query: fulfillmentOrders). */
  fulfillmentOrderGids?: string[];
  /** Odoo stock.picking name to poll for `state=done`. */
  pickingName?: string;
  trackingNumber?: string;
  carrierName?: string;
  /** Partial fulfillment lines (when allowPartial). */
  fulfillmentOrderLineItems?: Array<{ id: string; quantity: number }>;
}

const PICKING_FIELDS = ["id", "name", "state", "carrier_tracking_ref", "carrier_id", "origin"];

/** Shopify `FulfillmentOrderStatus` values from which `fulfillmentCreate` can still run. */
export const FULFILLABLE_FULFILLMENT_ORDER_STATUSES = ["OPEN", "IN_PROGRESS"] as const;

/** Keep only fulfillment orders that can still accept a fulfillment (drop CLOSED/CANCELLED/ON_HOLD/INCOMPLETE/SCHEDULED). */
export function filterFulfillableFulfillmentOrders<T extends { id: string; status: string }>(orders: T[]): T[] {
  const ok = new Set<string>(FULFILLABLE_FULFILLMENT_ORDER_STATUSES);
  return orders.filter((o) => Boolean(o.id) && ok.has(o.status));
}

function carrierName(picking: OdooRecord): string | undefined {
  const c = picking["carrier_id"];
  if (typeof c === "string") return c;
  if (Array.isArray(c) && c.length >= 2) return String(c[1]);
  if (c && typeof c === "object" && "name" in (c as object)) return String((c as { name?: unknown }).name);
  return undefined;
}

function trackingNumber(picking: OdooRecord): string | undefined {
  if (typeof picking["carrier_tracking_ref"] === "string") return picking["carrier_tracking_ref"];
  return undefined;
}

export function odooDeliveryToShopifyFulfillment(
  picking: OdooRecord,
  settings: FulfillmentSyncSettings,
  fulfillmentOrderGids: string[],
): ShopifyFulfillmentCreateInput {
  const tracking = trackingNumber(picking);
  const primaryFo = fulfillmentOrderGids[0];
  if (!primaryFo) throw new Error("E_MAPPING_FULFILLMENT_ORDER_MISSING: no real fulfillmentOrderGid; refusing fake GID"); // C2.2
  let trackingInfo: ShopifyFulfillmentCreateInput["trackingInfo"];
  if (tracking) {
    trackingInfo = { number: tracking };
    const company = carrierName(picking);
    if (company) trackingInfo.company = company;
  }
  const input: ShopifyFulfillmentCreateInput = {
    fulfillmentOrderId: primaryFo,
    notifyCustomer: settings.notifyCustomer,
    lineItemsByFulfillmentOrder: fulfillmentOrderGids.map((id) => ({ fulfillmentOrderId: id })),
  };
  if (trackingInfo) input.trackingInfo = trackingInfo;
  return input;
}

/** GraphQL `FulfillmentInput` (drop our helper `fulfillmentOrderId`). */
export function toGraphqlFulfillmentInput(input: ShopifyFulfillmentCreateInput): {
  notifyCustomer: boolean;
  trackingInfo?: ShopifyFulfillmentCreateInput["trackingInfo"];
  lineItemsByFulfillmentOrder: ShopifyFulfillmentCreateInput["lineItemsByFulfillmentOrder"];
} {
  return {
    notifyCustomer: input.notifyCustomer,
    ...(input.trackingInfo ? { trackingInfo: input.trackingInfo } : {}),
    lineItemsByFulfillmentOrder: input.lineItemsByFulfillmentOrder,
  };
}

const FULFILLMENT_CREATE = `mutation FulfillmentCreate($fulfillment: FulfillmentInput!) {
  fulfillmentCreate(fulfillment: $fulfillment) {
    fulfillment { id status trackingInfo { company number url } }
    userErrors { field message }
  }
}`;

function planFulfillmentWrites(payload: FulfillmentSyncPayload): HandlerPlannedWrite[] {
  if (!payload.odooPicking && !payload.pickingName) return [];
  return [
    {
      system: "shopify",
      action: "fulfillmentCreate",
      model: "Fulfillment",
      summary: `Create fulfillment for picking ${String(payload.odooPicking?.["name"] ?? payload.pickingName ?? "")}`,
    },
  ];
}

function pickingState(p: OdooRecord): string | undefined {
  return typeof p["state"] === "string" ? p["state"] : undefined;
}

/** R5: resolve a done Odoo `stock.picking`; poll `stock.picking` `state=done`. */
async function resolveDonePicking(odoo: OdooSyncPort, payload: FulfillmentSyncPayload): Promise<OdooRecord | null> {
  if (payload.odooPicking && pickingState(payload.odooPicking) === "done") return payload.odooPicking;
  const name =
    (typeof payload.odooPicking?.["name"] === "string" ? (payload.odooPicking["name"] as string) : undefined) ??
    payload.pickingName;
  if (name) {
    const rows = await odoo.searchRead("stock.picking", [["name", "=", name], ["state", "=", "done"]], PICKING_FIELDS, 1);
    if (rows[0]) return rows[0];
  }
  // If caller supplied a picking without `state`, accept it (some adapters omit state).
  if (payload.odooPicking && pickingState(payload.odooPicking) === undefined) return payload.odooPicking;
  return null;
}

export const fulfillmentHandler: EntitySyncHandler<FulfillmentSyncPayload> = {
  entityType: "fulfillment",
  async handle(ctx, payload): Promise<HandlerResult> {
    const settings = ctx.settings.fulfillment;
    if (!settings.enabled || settings.direction === "disabled") {
      return { ok: true, entityType: "fulfillment", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, skipped: true, skipReason: "fulfillment sync disabled" };
    }

    const planned = planFulfillmentWrites(payload);
    if (planned.length === 0) {
      return { ok: false, entityType: "fulfillment", dryRun: ctx.dryRun, writesPlanned: [], writesApplied: 0, errors: ["Missing odooPicking / pickingName"] };
    }

    const picking = await resolveDonePicking(ctx.odoo, payload);
    if (!picking) {
      return { ok: false, entityType: "fulfillment", dryRun: ctx.dryRun, writesPlanned: planned, writesApplied: 0, errors: ["Odoo picking not done (state != done)"] };
    }

    // dry-run: no Shopify call; do NOT fabricate a FulfillmentOrder GID.
    if (ctx.dryRun) {
      ctx.log("info", "fulfillment dry-run", { fulfillmentOrderGids: payload.fulfillmentOrderGids ?? [] });
      return { ok: true, entityType: "fulfillment", dryRun: true, writesPlanned: planned, writesApplied: 0 };
    }

    const baseInput = odooDeliveryToShopifyFulfillment(
      picking,
      settings,
      payload.fulfillmentOrderGids ?? [], // C2.2: no fake FO GID
    );
    const partialLines = payload.fulfillmentOrderLineItems;
    const input: ShopifyFulfillmentCreateInput =
      settings.allowPartial && partialLines
        ? {
            ...baseInput,
            lineItemsByFulfillmentOrder: baseInput.lineItemsByFulfillmentOrder.map((l) => ({ ...l, fulfillmentOrderLineItems: partialLines })),
          }
        : baseInput;

    const res = await ctx.shopify.graphql<{ fulfillmentCreate?: { userErrors?: { message: string }[] } }>(FULFILLMENT_CREATE, { fulfillment: toGraphqlFulfillmentInput(input) });
    const userErrors = [...(res.userErrors ?? []), ...(res.data?.fulfillmentCreate?.userErrors ?? [])];
    if (userErrors.length > 0) {
      const msg = userErrors.map((e) => e.message).join("; ");
      ctx.log("error", "fulfillmentCreate userErrors", { msg });
      return { ok: false, entityType: "fulfillment", dryRun: false, writesPlanned: planned, writesApplied: 0, errors: [msg] };
    }

    return { ok: true, entityType: "fulfillment", dryRun: false, writesPlanned: planned, writesApplied: 1 };
  },
};

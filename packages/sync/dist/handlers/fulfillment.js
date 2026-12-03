const PICKING_FIELDS = ["id", "name", "state", "carrier_tracking_ref", "carrier_id", "origin"];
/** Shopify `FulfillmentOrderStatus` values from which `fulfillmentCreate` can still run. */
export const FULFILLABLE_FULFILLMENT_ORDER_STATUSES = ["OPEN", "IN_PROGRESS"];
/** Keep only fulfillment orders that can still accept a fulfillment (drop CLOSED/CANCELLED/ON_HOLD/INCOMPLETE/SCHEDULED). */
export function filterFulfillableFulfillmentOrders(orders) {
    const ok = new Set(FULFILLABLE_FULFILLMENT_ORDER_STATUSES);
    return orders.filter((o) => Boolean(o.id) && ok.has(o.status));
}
function carrierName(picking) {
    const c = picking["carrier_id"];
    if (typeof c === "string")
        return c;
    if (Array.isArray(c) && c.length >= 2)
        return String(c[1]);
    if (c && typeof c === "object" && "name" in c)
        return String(c.name);
    return undefined;
}
function trackingNumber(picking) {
    if (typeof picking["carrier_tracking_ref"] === "string")
        return picking["carrier_tracking_ref"];
    return undefined;
}
export function odooDeliveryToShopifyFulfillment(picking, settings, fulfillmentOrderGids) {
    const tracking = trackingNumber(picking);
    const primaryFo = fulfillmentOrderGids[0];
    if (!primaryFo)
        throw new Error("E_MAPPING_FULFILLMENT_ORDER_MISSING: no real fulfillmentOrderGid; refusing fake GID"); // C2.2
    let trackingInfo;
    if (tracking) {
        trackingInfo = { number: tracking };
        const company = carrierName(picking);
        if (company)
            trackingInfo.company = company;
    }
    const input = {
        fulfillmentOrderId: primaryFo,
        notifyCustomer: settings.notifyCustomer,
        lineItemsByFulfillmentOrder: fulfillmentOrderGids.map((id) => ({ fulfillmentOrderId: id })),
    };
    if (trackingInfo)
        input.trackingInfo = trackingInfo;
    return input;
}
/** GraphQL `FulfillmentInput` (drop our helper `fulfillmentOrderId`). */
export function toGraphqlFulfillmentInput(input) {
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
function planFulfillmentWrites(payload) {
    if (!payload.odooPicking && !payload.pickingName)
        return [];
    return [
        {
            system: "shopify",
            action: "fulfillmentCreate",
            model: "Fulfillment",
            summary: `Create fulfillment for picking ${String(payload.odooPicking?.["name"] ?? payload.pickingName ?? "")}`,
        },
    ];
}
function pickingState(p) {
    return typeof p["state"] === "string" ? p["state"] : undefined;
}
/** R5: resolve a done Odoo `stock.picking`; poll `stock.picking` `state=done`. */
async function resolveDonePicking(odoo, payload) {
    if (payload.odooPicking && pickingState(payload.odooPicking) === "done")
        return payload.odooPicking;
    const name = (typeof payload.odooPicking?.["name"] === "string" ? payload.odooPicking["name"] : undefined) ??
        payload.pickingName;
    if (name) {
        const rows = await odoo.searchRead("stock.picking", [["name", "=", name], ["state", "=", "done"]], PICKING_FIELDS, 1);
        if (rows[0])
            return rows[0];
    }
    // If caller supplied a picking without `state`, accept it (some adapters omit state).
    if (payload.odooPicking && pickingState(payload.odooPicking) === undefined)
        return payload.odooPicking;
    return null;
}
export const fulfillmentHandler = {
    entityType: "fulfillment",
    async handle(ctx, payload) {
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
        const baseInput = odooDeliveryToShopifyFulfillment(picking, settings, payload.fulfillmentOrderGids ?? []);
        const partialLines = payload.fulfillmentOrderLineItems;
        const input = settings.allowPartial && partialLines
            ? {
                ...baseInput,
                lineItemsByFulfillmentOrder: baseInput.lineItemsByFulfillmentOrder.map((l) => ({ ...l, fulfillmentOrderLineItems: partialLines })),
            }
            : baseInput;
        const res = await ctx.shopify.graphql(FULFILLMENT_CREATE, { fulfillment: toGraphqlFulfillmentInput(input) });
        const userErrors = [...(res.userErrors ?? []), ...(res.data?.fulfillmentCreate?.userErrors ?? [])];
        if (userErrors.length > 0) {
            const msg = userErrors.map((e) => e.message).join("; ");
            ctx.log("error", "fulfillmentCreate userErrors", { msg });
            return { ok: false, entityType: "fulfillment", dryRun: false, writesPlanned: planned, writesApplied: 0, errors: [msg] };
        }
        return { ok: true, entityType: "fulfillment", dryRun: false, writesPlanned: planned, writesApplied: 1 };
    },
};
//# sourceMappingURL=fulfillment.js.map
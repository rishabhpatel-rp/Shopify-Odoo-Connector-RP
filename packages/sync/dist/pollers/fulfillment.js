/** Wave C2 pure mapping; app script resolves shopifyOrderGid + FOs + enqueues. */
export const PICKING_DONE_FIELDS = ["id", "name", "state", "carrier_tracking_ref", "carrier_id", "origin", "sale_id", "write_date"];
function carrierName(p) {
    const c = p["carrier_id"];
    if (typeof c === "string")
        return c;
    if (Array.isArray(c) && c.length >= 2)
        return String(c[1]);
    return undefined;
}
/** Build a schedule job body for a `stock.picking` `state=done`. */
export function fulfillmentJobFromPicking(picking, opts) {
    const id = typeof picking["id"] === "number" ? picking["id"] : 0;
    const name = typeof picking["name"] === "string" ? picking["name"] : String(id);
    return {
        shopId: opts.shopId,
        pickingId: id,
        pickingName: name,
        shopifyOrderGid: opts.shopifyOrderGid,
        fulfillmentOrderGids: opts.fulfillmentOrderGids,
        ...(typeof picking["carrier_tracking_ref"] === "string" ? { trackingNumber: picking["carrier_tracking_ref"] } : {}),
        ...(carrierName(picking) ? { carrierName: carrierName(picking) } : {}),
        ...(typeof picking["write_date"] === "string" ? { writeDate: picking["write_date"] } : {}),
    };
}
/** Map picking → Shopify order GID via Odoo `origin`/`sale_id` name; caller resolves EntityLink. */
export function orderRefFromPicking(picking) {
    const sale = picking["sale_id"];
    if (Array.isArray(sale) && sale.length >= 2)
        return String(sale[1]);
    if (typeof picking["origin"] === "string")
        return picking["origin"];
    return null;
}
//# sourceMappingURL=fulfillment.js.map
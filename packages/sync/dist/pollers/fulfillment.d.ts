import type { OdooRecord } from "@shopify-odoo/odoo-client";
/** Wave C2 pure mapping; app script resolves shopifyOrderGid + FOs + enqueues. */
export declare const PICKING_DONE_FIELDS: readonly ["id", "name", "state", "carrier_tracking_ref", "carrier_id", "origin", "sale_id", "write_date"];
export interface FulfillmentJobPlan {
    shopId: string;
    pickingId: number;
    pickingName: string;
    shopifyOrderGid: string;
    fulfillmentOrderGids: string[];
    trackingNumber?: string;
    carrierName?: string;
    writeDate?: string;
}
/** Build a schedule job body for a `stock.picking` `state=done`. */
export declare function fulfillmentJobFromPicking(picking: OdooRecord, opts: {
    shopId: string;
    shopifyOrderGid: string;
    fulfillmentOrderGids: string[];
}): FulfillmentJobPlan;
/** Map picking → Shopify order GID via Odoo `origin`/`sale_id` name; caller resolves EntityLink. */
export declare function orderRefFromPicking(picking: OdooRecord): string | null;
//# sourceMappingURL=fulfillment.d.ts.map
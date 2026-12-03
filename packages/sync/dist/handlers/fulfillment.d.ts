import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { FulfillmentSyncSettings } from "../settings.js";
import type { EntitySyncHandler } from "./types.js";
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
        fulfillmentOrderLineItems?: Array<{
            id: string;
            quantity: number;
        }>;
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
    fulfillmentOrderLineItems?: Array<{
        id: string;
        quantity: number;
    }>;
}
/** Shopify `FulfillmentOrderStatus` values from which `fulfillmentCreate` can still run. */
export declare const FULFILLABLE_FULFILLMENT_ORDER_STATUSES: readonly ["OPEN", "IN_PROGRESS"];
/** Keep only fulfillment orders that can still accept a fulfillment (drop CLOSED/CANCELLED/ON_HOLD/INCOMPLETE/SCHEDULED). */
export declare function filterFulfillableFulfillmentOrders<T extends {
    id: string;
    status: string;
}>(orders: T[]): T[];
export declare function odooDeliveryToShopifyFulfillment(picking: OdooRecord, settings: FulfillmentSyncSettings, fulfillmentOrderGids: string[]): ShopifyFulfillmentCreateInput;
/** GraphQL `FulfillmentInput` (drop our helper `fulfillmentOrderId`). */
export declare function toGraphqlFulfillmentInput(input: ShopifyFulfillmentCreateInput): {
    notifyCustomer: boolean;
    trackingInfo?: ShopifyFulfillmentCreateInput["trackingInfo"];
    lineItemsByFulfillmentOrder: ShopifyFulfillmentCreateInput["lineItemsByFulfillmentOrder"];
};
export declare const fulfillmentHandler: EntitySyncHandler<FulfillmentSyncPayload>;
//# sourceMappingURL=fulfillment.d.ts.map
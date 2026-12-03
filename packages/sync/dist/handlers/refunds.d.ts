import type { EntitySyncHandler } from "./types.js";
export interface RefundLineInput {
    shopifyLineItemGid?: string;
    quantity: number;
    /** Shopify RefundLineItem subtotal (total for refunded qty, shop currency) OR per-unit; see `unitPrice`. */
    amount: string;
    restock: boolean;
    odooProductId?: number;
}
export interface RefundSyncPayload {
    direction: "shopify_to_odoo";
    shopifyRefundGid?: string;
    shopifyOrderGid?: string;
    odooInvoiceId?: number;
    odooSaleOrderId?: number;
    /** cancel before delivery → cancel SO; after → credit/return flow */
    cancelMode?: "before_delivery" | "after_delivery" | "refund_only";
    lines: RefundLineInput[];
    shippingRefund?: string;
    currencyCode?: string;
}
/** Shopify `subtotal`/`subtotalSet` is total for refunded qty; Odoo `price_unit` is per unit. */
export declare function refundUnitPrice(line: RefundLineInput): number;
export declare const refundHandler: EntitySyncHandler<RefundSyncPayload>;
//# sourceMappingURL=refunds.d.ts.map
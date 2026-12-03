import type { ShopifyProductView, ShopifyCustomerView, ShopifyOrderView } from "./mapping.js";
import type { RefundSyncPayload } from "./handlers/refunds.js";
import type { SyncEntityType } from "./handlers/types.js";
/** W1/W2/W3: adapt a raw Shopify webhook payload to the entity handler payload. */
export declare function adaptWebhookPayload(entityType: SyncEntityType, raw: Record<string, unknown>, topic?: string): unknown;
export declare function shopifyProductViewFromWebhook(raw: Record<string, unknown>): ShopifyProductView;
export declare function shopifyCustomerViewFromWebhook(raw: Record<string, unknown>): ShopifyCustomerView;
export declare function shopifyOrderViewFromWebhook(raw: Record<string, unknown>): ShopifyOrderView;
/** Wave C1: raw Shopify `refunds/create` → RefundSyncPayload. */
export declare function refundPayloadFromWebhook(raw: Record<string, unknown>): RefundSyncPayload;
//# sourceMappingURL=webhook-to-payload.d.ts.map
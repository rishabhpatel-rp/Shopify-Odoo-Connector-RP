/** Headers Shopify sends on webhooks (lowercase keys after normalization). */
export interface ShopifyWebhookHeaders {
    "x-shopify-hmac-sha256"?: string;
    "x-shopify-shop-domain"?: string;
    "x-shopify-topic"?: string;
    "x-shopify-webhook-id"?: string;
    "x-shopify-api-version"?: string;
    [key: string]: string | undefined;
}
export declare const PRIVACY_TOPICS: readonly ["customers/data_request", "customers/redact", "shop/redact"];
export type PrivacyTopic = (typeof PRIVACY_TOPICS)[number];
export declare const UNINSTALL_TOPIC: "app/uninstalled";
export declare const SCOPES_UPDATE_TOPIC: "app/scopes_update";
export type WebhookAcceptance = {
    ok: true;
    duplicate: boolean;
} | {
    ok: false;
    status: 401 | 400;
    reason: string;
};
export interface WebhookDedupeStore {
    /** Returns true if this webhook id was already seen (and records it atomically). */
    seenOrRecord(webhookId: string, topic: string, shopId: string): Promise<boolean>;
}
export interface WebhookSink {
    /** Persist raw event for async processing. Must not throw on duplicate. */
    persist(event: PersistedWebhook): Promise<void>;
}
export interface PersistedWebhook {
    shopId: string;
    topic: string;
    webhookId: string;
    rawBody: string;
    receivedAt: string;
}
export interface WebhookJobQueue {
    /** Enqueue async processing. Keyed for per-record serialization by caller. */
    enqueue(job: {
        shopId: string;
        topic: string;
        webhookId: string;
    }): Promise<void>;
}
export interface ReceiveWebhookInput {
    rawBody: string;
    headers: ShopifyWebhookHeaders;
    secret: string;
    dedupe: WebhookDedupeStore;
    sink?: WebhookSink;
    queue?: WebhookJobQueue;
    now?: () => string;
}
/**
 * Framework-agnostic webhook intake:
 * verify HMAC on raw body → derive shop → dedupe by webhook id → persist → enqueue → accept.
 * HTTP layer returns 200 fast for accepted/duplicate, 401 for bad HMAC.
 */
export declare function receiveShopifyWebhook(input: ReceiveWebhookInput): Promise<WebhookAcceptance>;
//# sourceMappingURL=webhook-receiver.d.ts.map
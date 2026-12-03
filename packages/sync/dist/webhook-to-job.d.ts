import type { SyncEntityType } from "./handlers/types.js";
/** W7 webhook topic registration → entity. Both slash-form and Shopify enum-form keys. */
export declare const WEBHOOK_TOPIC_TO_ENTITY: Record<string, SyncEntityType>;
/** Slash topics to register in shopify.app.toml / WebhookManager (W7). */
export declare const SYNC_WEBHOOK_TOPICS: string[];
export declare function entityTypeForTopic(topic: string): SyncEntityType | null;
export interface WebhookJobBody {
    source: "webhook";
    topic: string;
    entityType: SyncEntityType;
    entityId: string;
    webhookId: string;
    payload: Record<string, unknown>;
    triggeredAt?: string;
}
export declare function extractEntityId(entityType: SyncEntityType, payload: Record<string, unknown>): string | null;
/** Build a per-record-serialized queue job body from a verified webhook. */
export declare function webhookToJobBody(shopId: string, topic: string, payload: Record<string, unknown>, webhookId: string, triggeredAt?: string): {
    shopId: string;
    body: WebhookJobBody;
    serializationKey: string;
} | null;
//# sourceMappingURL=webhook-to-job.d.ts.map
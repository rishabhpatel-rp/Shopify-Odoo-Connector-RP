import type { JobQueue } from "@shopify-odoo/queue";
import type { SyncEntityType } from "./handlers/types.js";
import type { HandlerContext, HandlerResult, EntitySyncHandler } from "./handlers/types.js";
import { type WebhookJobBody } from "./webhook-to-job.js";
/** Provides a fully-wired HandlerContext for a shop (decrypted Odoo + Shopify ports + settings + log). */
export type HandlerContextFactory = (shopId: string, entityType: SyncEntityType) => Promise<HandlerContext>;
export interface DispatchDeps {
    registry: {
        run(entityType: SyncEntityType, ctx: HandlerContext, payload: unknown): Promise<HandlerResult>;
    };
    contextFactory: HandlerContextFactory;
}
export interface DispatchOutcome {
    ok: boolean;
    result?: HandlerResult;
    error?: string;
    /** webhook id for dedupe/logging */
    webhookId?: string;
}
/** W0: webhook-job → decrypted context → entity handler. Throws on handler error so worker nacks. */
export declare function dispatchWebhookJob(body: WebhookJobBody, shopId: string, deps: DispatchDeps): Promise<DispatchOutcome>;
/** W0: push a verified webhook onto the queue (per-record serialization). */
export declare function enqueueWebhookJob(queue: JobQueue, input: {
    shopId: string;
    topic: string;
    payload: Record<string, unknown>;
    webhookId: string;
    triggeredAt?: string;
}): Promise<string | null>;
export type { EntitySyncHandler };
//# sourceMappingURL=job-dispatch.d.ts.map
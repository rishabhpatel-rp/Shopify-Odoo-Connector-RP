import type { HandlerContext, HandlerResult, SyncEntityType } from "./handlers/types.js";
import type { EntityHandlerRegistry } from "./handler-registry.js";
import type { SyncQueueJobBody } from "./job-body.js";
export interface DispatchSyncDeps {
    registry: Pick<EntityHandlerRegistry, "run">;
    contextFactory: (shopId: string, entityType: SyncEntityType, opts?: {
        dryRun?: boolean;
    }) => Promise<HandlerContext>;
}
/**
 * Wave A1 (plan §2): unified dispatch for ALL sources (webhook | manual | schedule | reconciliation).
 * - webhook + topic → adaptWebhookPayload (extend per entity).
 * - other sources → body.payload as already-shaped handler payload.
 * - audit entityType → caller handles AuditRunner; passed through as payload.
 * Throws on hard failure so the worker can nack.
 */
export declare function dispatchSyncJobBody(body: SyncQueueJobBody, shopId: string, deps: DispatchSyncDeps): Promise<{
    ok: boolean;
    result?: HandlerResult;
}>;
//# sourceMappingURL=dispatch-sync-job.d.ts.map
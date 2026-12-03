import type { SyncEntityType } from "./handlers/types.js";
import type { SyncJobSource } from "./sync-types.js";
export type { SyncJobSource };
/** Wave A (plan §2): canonical queue job body for ALL sources. */
export interface SyncQueueJobBody {
    source: SyncJobSource;
    entityType: string;
    entityId: string;
    direction: string;
    payload: Record<string, unknown>;
    /** present for webhooks */
    topic?: string;
    webhookId?: string;
    /** Prisma SyncJob.id when known */
    syncJobId?: string;
    /** create | update | cancel | paid | fulfill | delete | upsert | audit … */
    operation?: string;
    triggeredAt?: string;
    /** C3.2 payout dry-run etc.: run handler with ctx.dryRun=true (no Odoo/Shopify writes). */
    dryRun?: boolean;
}
/** `shopId:entityType:entityId` per-record serialization (plan §9 / Wave A). */
export declare function syncSerializationKey(shopId: string, entityType: string, entityId: string): string;
export type { SyncEntityType };
//# sourceMappingURL=job-body.d.ts.map
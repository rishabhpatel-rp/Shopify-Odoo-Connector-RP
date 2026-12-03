export type SyncJobSource = "webhook" | "reconciliation" | "manual" | "schedule";
export interface SyncJobRecord {
    id: string;
    shopId: string;
    entityType: string;
    entityId: string;
    direction: string;
    status: string;
    attempts: number;
    payload: Record<string, unknown>;
    source: SyncJobSource;
    lastError?: string | null;
}
export interface EntityLinkRecord {
    id: string;
    shopId: string;
    entityType: string;
    shopifyGid: string;
    odooModel: string;
    odooId: string;
    hashShopify?: string | null;
    hashOdoo?: string | null;
    lastSyncedAt?: Date | null;
    lastWrittenBy?: string | null;
}
export interface SyncLogInput {
    shopId: string;
    jobId?: string | null;
    level: "debug" | "info" | "warn" | "error";
    code?: string | null;
    message: string;
    meta?: Record<string, unknown>;
}
export interface HashSnapshot {
    hashShopify: string;
    hashOdoo: string;
}
export interface ReadResult extends Partial<HashSnapshot> {
    shopifyPayload?: unknown;
    odooPayload?: unknown;
}
export interface WriteSpy {
    shopifyWrites: number;
    odooWrites: number;
}
export interface SyncTransports {
    readShopify(shopId: string, entityType: string, entityId: string): Promise<unknown>;
    readOdoo(shopId: string, entityType: string, entityId: string): Promise<unknown>;
    writeShopify?(shopId: string, entityType: string, entityId: string, data: unknown): Promise<void>;
    writeOdoo?(shopId: string, entityType: string, entityId: string, data: unknown): Promise<void>;
}
export interface SyncPersistence {
    findEntityLink(shopId: string, entityType: string, entityId: string): Promise<EntityLinkRecord | null>;
    upsertEntityLink(link: Omit<EntityLinkRecord, "id"> & {
        id?: string;
    }): Promise<EntityLinkRecord>;
    appendSyncLog(entry: SyncLogInput): Promise<void>;
}
/** Hash + optional write planning for `JobRunner` / `AuditRunner` (not entity `EntitySyncHandler`). */
export type JobHashHandler = {
    computeHashes(shopId: string, entityType: string, entityId: string, reads: {
        shopify: unknown;
        odoo: unknown;
    }): Promise<HashSnapshot>;
    buildWritePayload?(shopId: string, entityType: string, entityId: string, reads: {
        shopify: unknown;
        odoo: unknown;
    }): Promise<{
        shopify?: unknown;
        odoo?: unknown;
    }>;
};
export type JobRunResult = "completed" | "skipped" | "failed";
//# sourceMappingURL=sync-types.d.ts.map
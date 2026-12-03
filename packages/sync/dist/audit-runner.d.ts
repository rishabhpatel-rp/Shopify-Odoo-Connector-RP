import type { EntityLinkRecord, JobHashHandler, SyncPersistence, SyncTransports } from "./sync-types.js";
export interface AuditFinding {
    entityType: string;
    entityId: string;
    hashShopify: string;
    hashOdoo: string;
    linked: boolean;
    note?: string;
}
export interface AuditSummary {
    shopId: string;
    reviewed: number;
    linked: number;
    unlinked: number;
    findings: AuditFinding[];
}
export interface AuditRunnerOptions {
    dryRun?: boolean;
}
/**
 * Read-only first-sync review: reads Shopify/Odoo, appends SyncLog, never writes EntityLink when dryRun/audit.
 */
export declare class AuditRunner {
    private readonly persistence;
    private readonly transports;
    private readonly handler;
    private readonly options;
    constructor(persistence: SyncPersistence, transports: SyncTransports, handler: JobHashHandler, options?: AuditRunnerOptions);
    review(shopId: string, entities: Array<{
        entityType: string;
        entityId: string;
    }>): Promise<AuditSummary>;
    /** Guard: audit mode never mutates EntityLink rows. */
    assertNoEntityLinkWrites(_link: EntityLinkRecord): void;
}
//# sourceMappingURL=audit-runner.d.ts.map
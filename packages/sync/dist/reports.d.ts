/**
 * Phase 8 X5 — CSV reports built from tenant-scoped rows (caller passes only this shop's rows).
 * Row counts always equal input counts ("reports match DB counts"); counts are never re-derived.
 * No PII beyond what is already stored; secrets are never present on these rows.
 */
export interface SyncJobRow {
    id: string;
    shopId: string;
    entityType: string;
    entityId: string;
    direction: string;
    status: string;
    attempts: number;
    source: string;
    idempotencyKey?: string | null;
    error?: string | null;
    lastError?: string | null;
    startedAt?: Date | string | null;
    finishedAt?: Date | string | null;
    createdAt: Date | string;
}
export interface SyncLogRow {
    id: string;
    shopId: string;
    jobId?: string | null;
    level: string;
    entity?: string | null;
    entityId?: string | null;
    code?: string | null;
    message: string;
    createdAt: Date | string;
}
export interface EntityLinkRow {
    id: string;
    shopId: string;
    entityType: string;
    shopifyId: string;
    odooModel: string;
    odooId: string;
    status: string;
    lastWrittenBy?: string | null;
    lastSyncedAt?: Date | string | null;
}
export interface ConflictRow {
    id: string;
    shopId: string;
    entity: string;
    field: string;
    resolution?: string | null;
    resolvedAt?: Date | string | null;
    createdAt: Date | string;
}
export interface ImportRunRow {
    id: string;
    shopId: string;
    entity: string;
    status: string;
    cursor?: string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
}
export declare function syncJobsToCsv(rows: readonly SyncJobRow[]): string;
export declare function syncLogsToCsv(rows: readonly SyncLogRow[]): string;
export declare function entityLinksToCsv(rows: readonly EntityLinkRow[]): string;
export declare function conflictsToCsv(rows: readonly ConflictRow[]): string;
export declare function importRunsToCsv(rows: readonly ImportRunRow[]): string;
/** Simple counts by key; row counts are reported separately so reports can be checked against DB. */
export declare function countBy<T>(rows: readonly T[], key: (row: T) => string): Record<string, number>;
export interface ReportSummary {
    total: number;
    byStatus: Record<string, number>;
}
export declare function summarize(rows: readonly {
    status: string;
}[]): ReportSummary;
/** CSV content type + filename header value for HTTP responses. */
export declare function csvResponseHeaders(filename: string): Record<string, string>;
//# sourceMappingURL=reports.d.ts.map
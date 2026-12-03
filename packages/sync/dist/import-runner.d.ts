/**
 * Phase 8 X10 — resumable, idempotent historical import over the `ImportRun` model.
 *
 * Resilience contract:
 * - **Checkpoint per item**: `progress` + `cursor` are persisted after every item and page.
 * - **Kill mid-batch → resume**: re-loading the run and calling {@link processImport} again
 *   continues from the last checkpoint; already-applied item ids are skipped (`appliedIds`),
 *   and `apply` itself must be idempotent (sync handlers upsert by EntityLink).
 * - **No duplicates**: an item id that was already applied is never re-applied on resume.
 * - **Per-item failure isolation**: one bad record is counted `failed` and does not lose others.
 * - **pause / resume / cancel**: durable status transitions; cancelled/completed runs are inert.
 * - **Tenancy**: every call is scoped by `shopId`; cross-shop access throws.
 */
export type ImportStatus = "pending" | "running" | "paused" | "completed" | "failed" | "cancelled";
export interface ImportItem {
    /** stable id for dedupe (Shopify GID / Odoo id / CSV row key) */
    id: string;
    payload: unknown;
}
export interface ImportPage {
    items: ImportItem[];
    /** opaque cursor for the next page; null when exhausted */
    nextCursor: string | null;
}
export interface ImportProgress {
    processed: number;
    applied: number;
    skipped: number;
    failed: number;
    /** ids already applied (dedupe on resume); bounded by caller in production via cursor */
    appliedIds: string[];
    /** last item-level error messages (capped) */
    errors: string[];
}
export interface ImportRunRecord {
    id: string;
    shopId: string;
    entity: string;
    range: Record<string, unknown>;
    status: ImportStatus;
    progress: ImportProgress;
    cursor: string | null;
}
export interface ImportStore {
    load(shopId: string, id: string): Promise<ImportRunRecord | null>;
    save(run: ImportRunRecord): Promise<void>;
}
export interface ImportDeps {
    store: ImportStore;
    /** fetch one page; `cursor` is the last completed page cursor (null = start) */
    fetchPage: (shopId: string, entity: string, cursor: string | null, pageSize: number) => Promise<ImportPage>;
    /** apply one item; MUST be idempotent; called at most once per item id per durable checkpoint */
    apply: (shopId: string, entity: string, item: ImportItem) => Promise<void>;
}
export declare function emptyImportProgress(): ImportProgress;
export declare function createImportRun(store: ImportStore, input: {
    shopId: string;
    entity: string;
    range?: Record<string, unknown>;
    id?: string;
}): Promise<ImportRunRecord>;
export interface ProcessImportOptions {
    pageSize?: number;
    maxPages?: number;
    /** test seam: invoked after each item applied, before checkpoint; throwing aborts (simulates kill) */
    onItem?: (item: ImportItem) => void | Promise<void>;
}
/**
 * Drive an import run to completion (or until paused/cancelled), checkpointing as it goes.
 * Safe to call again after a kill/pause; already-applied items are skipped.
 */
export declare function processImport(shopId: string, runId: string, deps: ImportDeps, opts?: ProcessImportOptions): Promise<ImportRunRecord>;
export declare function pauseImport(shopId: string, runId: string, store: ImportStore): Promise<ImportRunRecord>;
export declare function cancelImport(shopId: string, runId: string, store: ImportStore): Promise<ImportRunRecord>;
export declare function resumeImport(shopId: string, runId: string, deps: ImportDeps, opts?: ProcessImportOptions): Promise<ImportRunRecord>;
/** In-memory ImportStore for tests. */
export declare class MemoryImportStore implements ImportStore {
    private rows;
    load(shopId: string, id: string): Promise<ImportRunRecord | null>;
    save(run: ImportRunRecord): Promise<void>;
    /** raw access for tests */
    snapshot(shopId: string, id: string): ImportRunRecord | null;
}
//# sourceMappingURL=import-runner.d.ts.map
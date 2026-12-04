import { assertShopId } from "@shopify-odoo/core";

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

const EMPTY_PROGRESS: ImportProgress = { processed: 0, applied: 0, skipped: 0, failed: 0, appliedIds: [], errors: [] };
const MAX_ERRORS = 50;

export function emptyImportProgress(): ImportProgress {
  return { ...EMPTY_PROGRESS, appliedIds: [], errors: [] };
}

export async function createImportRun(
  store: ImportStore,
  input: { shopId: string; entity: string; range?: Record<string, unknown>; id?: string },
): Promise<ImportRunRecord> {
  const shopId = assertShopId(input.shopId);
  const run: ImportRunRecord = {
    id: input.id ?? `imp_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
    shopId,
    entity: input.entity,
    range: input.range ?? {},
    status: "pending",
    progress: emptyImportProgress(),
    cursor: null,
  };
  await store.save(run);
  return run;
}

async function loadScoped(store: ImportStore, shopId: string, id: string): Promise<ImportRunRecord> {
  const run = await store.load(assertShopId(shopId), id);
  if (!run) throw new Error(`E_IMPORT_NOT_FOUND: ${id}`);
  if (run.shopId !== shopId) throw new Error("E_TENANT_ISOLATION: cross-shop import access blocked");
  return run;
}

/**
 * Recompute counters from appliedIds + failed to avoid drift across resume.
 * `processed = applied + failed`. `skipped` is informational (already-applied re-scans on resume)
 * and never inflates `processed` or `applied`.
 */
function recount(p: ImportProgress): ImportProgress {
  return { ...p, applied: p.appliedIds.length, processed: p.appliedIds.length + p.failed };
}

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
export async function processImport(
  shopId: string,
  runId: string,
  deps: ImportDeps,
  opts: ProcessImportOptions = {},
): Promise<ImportRunRecord> {
  const pageSize = Math.max(1, opts.pageSize ?? 100);
  const maxPages = opts.maxPages ?? Number.POSITIVE_INFINITY;

  let run = await loadScoped(deps.store, shopId, runId);
  if (run.status === "cancelled" || run.status === "completed") return run;
  // a paused run does nothing until explicitly resumed (resumeImport clears pause)
  if (run.status === "paused") return run;

  // re-check durable status (another worker may have paused/cancelled)
  run = { ...run, status: "running" };
  await deps.store.save(run);

  let pages = 0;
  while (pages < maxPages) {
    // honor durable pause/cancel between pages
    const current = await deps.store.load(shopId, runId);
    if (current?.status === "paused" || current?.status === "cancelled") return current;

    const page = await deps.fetchPage(shopId, run.entity, run.cursor, pageSize);
    pages += 1;

    for (const item of page.items) {
      // durable re-check inside page too
      const c = await deps.store.load(shopId, runId);
      if (c?.status === "paused" || c?.status === "cancelled") return c;
      run = c ?? run;

      if (run.progress.appliedIds.includes(item.id)) {
        run.progress = recount({ ...run.progress, skipped: run.progress.skipped + 1 });
        await deps.store.save(run);
        continue;
      }

      try {
        await deps.apply(shopId, run.entity, item);
        run.progress = recount({ ...run.progress, appliedIds: [...run.progress.appliedIds, item.id] });
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        run.progress = recount({
          ...run.progress,
          failed: run.progress.failed + 1,
          errors: [...run.progress.errors, `${item.id}: ${msg}`].slice(-MAX_ERRORS),
        });
      }
      // checkpoint per item
      await deps.store.save(run);
      await opts.onItem?.(item); // if this throws, checkpoint above already persisted → safe resume
    }

    run.cursor = page.nextCursor;
    await deps.store.save(run);
    if (page.nextCursor === null) {
      run.status = "completed";
      await deps.store.save(run);
      return run;
    }
  }
  return run;
}

export async function pauseImport(shopId: string, runId: string, store: ImportStore): Promise<ImportRunRecord> {
  const run = await loadScoped(store, shopId, runId);
  if (run.status === "running" || run.status === "pending") {
    run.status = "paused";
    await store.save(run);
  }
  return run;
}

export async function cancelImport(shopId: string, runId: string, store: ImportStore): Promise<ImportRunRecord> {
  const run = await loadScoped(store, shopId, runId);
  if (run.status !== "completed" && run.status !== "cancelled") {
    run.status = "cancelled";
    await store.save(run);
  }
  return run;
}

export async function resumeImport(shopId: string, runId: string, deps: ImportDeps, opts: ProcessImportOptions = {}): Promise<ImportRunRecord> {
  const run = await loadScoped(deps.store, shopId, runId);
  if (run.status === "cancelled" || run.status === "completed") return run;
  if (run.status === "paused") {
    await deps.store.save({ ...run, status: "running" });
  }
  return processImport(shopId, runId, deps, opts);
}

/** In-memory ImportStore for tests. */
export class MemoryImportStore implements ImportStore {
  private rows = new Map<string, ImportRunRecord>();
  async load(shopId: string, id: string): Promise<ImportRunRecord | null> {
    const r = this.rows.get(`${shopId}::${id}`);
    return r ? structuredClone(r) : null;
  }
  async save(run: ImportRunRecord): Promise<void> {
    this.rows.set(`${run.shopId}::${run.id}`, structuredClone(run));
  }
  /** raw access for tests */
  snapshot(shopId: string, id: string): ImportRunRecord | null {
    const r = this.rows.get(`${shopId}::${id}`);
    return r ? structuredClone(r) : null;
  }
}

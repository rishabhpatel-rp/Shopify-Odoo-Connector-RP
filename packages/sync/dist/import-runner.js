import { assertShopId } from "@shopify-odoo/core";
const EMPTY_PROGRESS = { processed: 0, applied: 0, skipped: 0, failed: 0, appliedIds: [], errors: [] };
const MAX_ERRORS = 50;
export function emptyImportProgress() {
    return { ...EMPTY_PROGRESS, appliedIds: [], errors: [] };
}
export async function createImportRun(store, input) {
    const shopId = assertShopId(input.shopId);
    const run = {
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
async function loadScoped(store, shopId, id) {
    const run = await store.load(assertShopId(shopId), id);
    if (!run)
        throw new Error(`E_IMPORT_NOT_FOUND: ${id}`);
    if (run.shopId !== shopId)
        throw new Error("E_TENANT_ISOLATION: cross-shop import access blocked");
    return run;
}
/**
 * Recompute counters from appliedIds + failed to avoid drift across resume.
 * `processed = applied + failed`. `skipped` is informational (already-applied re-scans on resume)
 * and never inflates `processed` or `applied`.
 */
function recount(p) {
    return { ...p, applied: p.appliedIds.length, processed: p.appliedIds.length + p.failed };
}
/**
 * Drive an import run to completion (or until paused/cancelled), checkpointing as it goes.
 * Safe to call again after a kill/pause; already-applied items are skipped.
 */
export async function processImport(shopId, runId, deps, opts = {}) {
    const pageSize = Math.max(1, opts.pageSize ?? 100);
    const maxPages = opts.maxPages ?? Number.POSITIVE_INFINITY;
    let run = await loadScoped(deps.store, shopId, runId);
    if (run.status === "cancelled" || run.status === "completed")
        return run;
    // a paused run does nothing until explicitly resumed (resumeImport clears pause)
    if (run.status === "paused")
        return run;
    // re-check durable status (another worker may have paused/cancelled)
    run = { ...run, status: "running" };
    await deps.store.save(run);
    let pages = 0;
    while (pages < maxPages) {
        // honor durable pause/cancel between pages
        const current = await deps.store.load(shopId, runId);
        if (current?.status === "paused" || current?.status === "cancelled")
            return current;
        const page = await deps.fetchPage(shopId, run.entity, run.cursor, pageSize);
        pages += 1;
        for (const item of page.items) {
            // durable re-check inside page too
            const c = await deps.store.load(shopId, runId);
            if (c?.status === "paused" || c?.status === "cancelled")
                return c;
            run = c ?? run;
            if (run.progress.appliedIds.includes(item.id)) {
                run.progress = recount({ ...run.progress, skipped: run.progress.skipped + 1 });
                await deps.store.save(run);
                continue;
            }
            try {
                await deps.apply(shopId, run.entity, item);
                run.progress = recount({ ...run.progress, appliedIds: [...run.progress.appliedIds, item.id] });
            }
            catch (err) {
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
export async function pauseImport(shopId, runId, store) {
    const run = await loadScoped(store, shopId, runId);
    if (run.status === "running" || run.status === "pending") {
        run.status = "paused";
        await store.save(run);
    }
    return run;
}
export async function cancelImport(shopId, runId, store) {
    const run = await loadScoped(store, shopId, runId);
    if (run.status !== "completed" && run.status !== "cancelled") {
        run.status = "cancelled";
        await store.save(run);
    }
    return run;
}
export async function resumeImport(shopId, runId, deps, opts = {}) {
    const run = await loadScoped(deps.store, shopId, runId);
    if (run.status === "cancelled" || run.status === "completed")
        return run;
    if (run.status === "paused") {
        await deps.store.save({ ...run, status: "running" });
    }
    return processImport(shopId, runId, deps, opts);
}
/** In-memory ImportStore for tests. */
export class MemoryImportStore {
    rows = new Map();
    async load(shopId, id) {
        const r = this.rows.get(`${shopId}::${id}`);
        return r ? structuredClone(r) : null;
    }
    async save(run) {
        this.rows.set(`${run.shopId}::${run.id}`, structuredClone(run));
    }
    /** raw access for tests */
    snapshot(shopId, id) {
        const r = this.rows.get(`${shopId}::${id}`);
        return r ? structuredClone(r) : null;
    }
}
//# sourceMappingURL=import-runner.js.map
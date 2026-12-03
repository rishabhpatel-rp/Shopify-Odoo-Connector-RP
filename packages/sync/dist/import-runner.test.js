import { describe, expect, it } from "vitest";
import { cancelImport, createImportRun, MemoryImportStore, pauseImport, processImport, resumeImport, } from "./import-runner.js";
/** Deterministic paginated source over `n` items. */
function source(items, pageSizeSeen = { pagesFetched: [] }) {
    return async (_shop, _entity, cursor, pageSize) => {
        pageSizeSeen.pagesFetched.push(cursor ?? "start");
        const start = cursor ? Number(cursor) : 0;
        const slice = items.slice(start, start + pageSize);
        const next = start + pageSize < items.length ? String(start + pageSize) : null;
        return { items: slice, nextCursor: next };
    };
}
function items(n, prefix = "i") {
    return Array.from({ length: n }, (_, i) => ({ id: `${prefix}${i + 1}`, payload: { n: i + 1 } }));
}
describe("resumable historical import (Phase 8 import resilience)", () => {
    it("processes all items across pages to completion; applied count matches", async () => {
        const store = new MemoryImportStore();
        const applied = [];
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r1" });
        const deps = { store, fetchPage: source(items(5)), apply: async (_s, _e, it) => { applied.push(it.id); } };
        const done = await processImport("shopA", run.id, deps, { pageSize: 2 });
        expect(done.status).toBe("completed");
        expect(done.progress.applied).toBe(5);
        expect(done.progress.processed).toBe(5);
        expect(applied).toEqual(["i1", "i2", "i3", "i4", "i5"]);
    });
    it("kill mid-batch → resume from checkpoint → NO duplicate applies", async () => {
        const store = new MemoryImportStore();
        const applied = [];
        const run = await createImportRun(store, { shopId: "shopA", entity: "product", id: "r-kill" });
        const fetchPage = source(items(4));
        let kills = 0;
        const deps = { store, fetchPage, apply: async (_s, _e, it) => { applied.push(it.id); } };
        // first attempt: kill (throw fatal) after 2 items applied + checkpointed
        await expect(processImport("shopA", run.id, deps, {
            pageSize: 10,
            onItem: () => { if (++kills === 2)
                throw new Error("KILL"); },
        })).rejects.toThrow("KILL");
        const mid = store.snapshot("shopA", run.id);
        expect(mid?.progress.applied).toBe(2); // first two checkpointed
        expect(applied).toEqual(["i1", "i2"]);
        // resume: already-applied items skipped; no duplicate applies
        const done = await processImport("shopA", run.id, deps, { pageSize: 10 });
        expect(done.status).toBe("completed");
        expect(done.progress.applied).toBe(4);
        // i1/i2 applied exactly once across both attempts; i3/i4 applied once
        expect(applied).toEqual(["i1", "i2", "i3", "i4"]);
        expect(applied.filter((x) => x === "i1").length).toBe(1);
    });
    it("idempotent apply: replaying a completed run is a no-op", async () => {
        const store = new MemoryImportStore();
        const applied = [];
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r-replay" });
        const deps = { store, fetchPage: source(items(3)), apply: async (_s, _e, it) => { applied.push(it.id); } };
        await processImport("shopA", run.id, deps, { pageSize: 10 });
        const countAfterFirst = applied.length;
        const again = await processImport("shopA", run.id, deps, { pageSize: 10 });
        expect(again.status).toBe("completed");
        expect(applied.length).toBe(countAfterFirst); // nothing re-applied
    });
    it("per-item failure isolation: one bad record does not lose others", async () => {
        const store = new MemoryImportStore();
        const applied = [];
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r-fail" });
        const deps = {
            store,
            fetchPage: source(items(4)),
            apply: async (_s, _e, it) => { if (it.id === "i2")
                throw new Error("bad row"); applied.push(it.id); },
        };
        const done = await processImport("shopA", run.id, deps, { pageSize: 10 });
        expect(done.status).toBe("completed");
        expect(done.progress.applied).toBe(3);
        expect(done.progress.failed).toBe(1);
        expect(done.progress.errors.some((e) => e.includes("i2"))).toBe(true);
        expect(applied).toEqual(["i1", "i3", "i4"]);
    });
    it("pause → resume continues; cancel stops; cancelled runs are inert", async () => {
        const store = new MemoryImportStore();
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r-pause" });
        const applied = [];
        const deps = { store, fetchPage: source(items(6)), apply: async (_s, _e, it) => { applied.push(it.id); } };
        // run only one page (maxPages=1) then pause
        await processImport("shopA", run.id, deps, { pageSize: 2, maxPages: 1 });
        await pauseImport("shopA", run.id, store);
        expect(store.snapshot("shopA", run.id)?.status).toBe("paused");
        const appliedAfterPause = applied.length;
        // paused run re-invoked directly does nothing new
        const paused = await processImport("shopA", run.id, deps, { pageSize: 2 });
        expect(paused.status).toBe("paused");
        expect(applied.length).toBe(appliedAfterPause);
        // resume → completes, no duplicates
        const done = await resumeImport("shopA", run.id, deps, { pageSize: 2 });
        expect(done.status).toBe("completed");
        expect(done.progress.applied).toBe(6);
        expect(new Set(applied).size).toBe(applied.length); // no duplicate applies
    });
    it("cancel stops a run; further processing is inert", async () => {
        const store = new MemoryImportStore();
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r-cancel" });
        const applied = [];
        const deps = { store, fetchPage: source(items(10)), apply: async (_s, _e, it) => { applied.push(it.id); } };
        await processImport("shopA", run.id, deps, { pageSize: 2, maxPages: 1 });
        await cancelImport("shopA", run.id, store);
        const n = applied.length;
        const res = await processImport("shopA", run.id, deps, { pageSize: 2 });
        expect(res.status).toBe("cancelled");
        expect(applied.length).toBe(n);
        expect(res.progress.applied).toBe(n);
    });
    it("multi-tenancy: shop B cannot process shop A's run", async () => {
        const store = new MemoryImportStore();
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r-tenant" });
        const deps = { store, fetchPage: source(items(1)), apply: async () => { } };
        await expect(processImport("shopB", run.id, deps)).rejects.toThrow(/cross-shop|E_TENANT_ISOLATION|E_IMPORT_NOT_FOUND/);
    });
    it("shopId is required", async () => {
        const store = new MemoryImportStore();
        await expect(createImportRun(store, { shopId: "  ", entity: "order" })).rejects.toThrow();
    });
    it("apply receives the caller's shopId (no cross-shop leakage)", async () => {
        const store = new MemoryImportStore();
        const run = await createImportRun(store, { shopId: "shopA", entity: "order", id: "r-shop" });
        const seen = [];
        await processImport("shopA", run.id, { store, fetchPage: source(items(1)), apply: async (s) => { seen.push(s); } });
        expect(seen).toEqual(["shopA"]);
    });
});
//# sourceMappingURL=import-runner.test.js.map
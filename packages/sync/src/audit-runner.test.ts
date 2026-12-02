import { describe, expect, it, vi } from "vitest";
import { AuditRunner } from "./audit-runner.js";
import type { JobHashHandler, SyncLogInput, SyncPersistence, SyncTransports } from "./sync-types.js";

describe("AuditRunner", () => {
  it("read-only audit logs findings and never upserts EntityLink", async () => {
    const logs: SyncLogInput[] = [];
    const upsert = vi.fn();
    const persistence: SyncPersistence = {
      findEntityLink: async () => null,
      upsertEntityLink: upsert,
      appendSyncLog: async (e) => {
        logs.push(e);
      },
    };
    const handler: JobHashHandler = {
      async computeHashes() {
        return { hashShopify: "h1", hashOdoo: "h2" };
      },
    };
    const transports: SyncTransports = {
      readShopify: async () => ({ id: 1 }),
      readOdoo: async () => ({ id: 2 }),
    };
    const audit = new AuditRunner(persistence, transports, handler, { dryRun: true });
    const summary = await audit.review("shop.myshopify.com", [{ entityType: "product", entityId: "1" }]);
    expect(summary.reviewed).toBe(1);
    expect(summary.unlinked).toBe(1);
    expect(upsert).not.toHaveBeenCalled();
    expect(logs.some((l) => l.meta?.["wroteEntityLink"] === false)).toBe(true);
  });
});
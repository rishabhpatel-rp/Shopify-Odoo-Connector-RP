import { describe, expect, it, vi } from "vitest";
import { AuditRunner } from "./audit-runner.js";
describe("AuditRunner", () => {
    it("read-only audit logs findings and never upserts EntityLink", async () => {
        const logs = [];
        const upsert = vi.fn();
        const persistence = {
            findEntityLink: async () => null,
            upsertEntityLink: upsert,
            appendSyncLog: async (e) => {
                logs.push(e);
            },
        };
        const handler = {
            async computeHashes() {
                return { hashShopify: "h1", hashOdoo: "h2" };
            },
        };
        const transports = {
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
//# sourceMappingURL=audit-runner.test.js.map
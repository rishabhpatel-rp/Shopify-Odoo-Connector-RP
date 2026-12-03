import { describe, expect, it, vi } from "vitest";
import { JobRunner } from "./job-runner.js";
import { SyncError } from "./sync-error.js";
function memoryPersistence() {
    const links = [];
    const logs = [];
    return {
        links,
        logs,
        async findEntityLink(shopId, entityType, entityId) {
            return (links.find((l) => l.shopId === shopId && l.entityType === entityType && l.shopifyGid === entityId) ??
                null);
        },
        async upsertEntityLink(link) {
            const row = {
                id: link.id ?? `link_${links.length + 1}`,
                shopId: link.shopId,
                entityType: link.entityType,
                shopifyGid: link.shopifyGid,
                odooModel: link.odooModel,
                odooId: link.odooId,
                hashShopify: link.hashShopify ?? null,
                hashOdoo: link.hashOdoo ?? null,
                lastSyncedAt: link.lastSyncedAt ?? null,
                lastWrittenBy: link.lastWrittenBy ?? null,
            };
            links.push(row);
            return row;
        },
        async appendSyncLog(entry) {
            logs.push(entry);
        },
    };
}
const handler = {
    async computeHashes(_shopId, _entityType, _entityId, reads) {
        return {
            hashShopify: `s:${JSON.stringify(reads.shopify)}`,
            hashOdoo: `o:${JSON.stringify(reads.odoo)}`,
        };
    },
    async buildWritePayload() {
        return { shopify: { patched: true }, odoo: { patched: true } };
    },
};
const job = {
    id: "job1",
    shopId: "tenant.myshopify.com",
    entityType: "product",
    entityId: "gid://shopify/Product/1",
    direction: "odoo_to_shopify",
    status: "pending",
    attempts: 0,
    payload: { odooModel: "product.product", odooId: "42" },
    source: "webhook",
};
describe("JobRunner", () => {
    it("dry-run never calls write transports (write-spy)", async () => {
        const persistence = memoryPersistence();
        const writeShopify = vi.fn(async () => { });
        const writeOdoo = vi.fn(async () => { });
        const transports = {
            readShopify: async () => ({ title: "A" }),
            readOdoo: async () => ({ name: "A" }),
            writeShopify,
            writeOdoo,
        };
        const spy = { shopifyWrites: 0, odooWrites: 0 };
        const runner = new JobRunner(persistence, transports, handler, { dryRun: true, writeSpy: spy });
        const result = await runner.run(job);
        expect(result).toBe("completed");
        expect(writeShopify).not.toHaveBeenCalled();
        expect(writeOdoo).not.toHaveBeenCalled();
        expect(spy.shopifyWrites).toBe(0);
        expect(spy.odooWrites).toBe(0);
        expect(persistence.links).toHaveLength(0);
    });
    it("skips duplicate job when EntityLink hashes match", async () => {
        const persistence = memoryPersistence();
        await persistence.upsertEntityLink({
            shopId: job.shopId,
            entityType: job.entityType,
            shopifyGid: job.entityId,
            odooModel: "product.product",
            odooId: "42",
            hashShopify: 's:{"title":"A"}',
            hashOdoo: 'o:{"name":"A"}',
        });
        const writeShopify = vi.fn(async () => { });
        const transports = {
            readShopify: async () => ({ title: "A" }),
            readOdoo: async () => ({ name: "A" }),
            writeShopify,
        };
        const runner = new JobRunner(persistence, transports, handler);
        const first = await runner.run(job);
        const second = await runner.run({ ...job, id: "job2" });
        expect(first).toBe("skipped");
        expect(second).toBe("skipped");
        expect(writeShopify).not.toHaveBeenCalled();
    });
    it("records SyncError codes on failure", async () => {
        const persistence = memoryPersistence();
        const transports = {
            readShopify: async () => {
                throw new SyncError("E_JOB_TRANSIENT", "transient");
            },
            readOdoo: async () => ({}),
        };
        const runner = new JobRunner(persistence, transports, handler);
        const result = await runner.run(job);
        expect(result).toBe("failed");
        expect(persistence.logs.some((l) => l.code === "E_JOB_TRANSIENT")).toBe(true);
    });
});
//# sourceMappingURL=job-runner.test.js.map
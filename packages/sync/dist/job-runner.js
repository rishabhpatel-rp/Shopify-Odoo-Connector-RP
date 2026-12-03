import { assertSameTenant, assertShopId } from "@shopify-odoo/core";
import { SyncError } from "./sync-error.js";
function hashesMatch(link, hashShopify, hashOdoo) {
    return link.hashShopify === hashShopify && link.hashOdoo === hashOdoo;
}
export class JobRunner {
    persistence;
    transports;
    handler;
    options;
    constructor(persistence, transports, handler, options = {}) {
        this.persistence = persistence;
        this.transports = transports;
        this.handler = handler;
        this.options = options;
    }
    async run(job) {
        const shopId = assertShopId(job.shopId);
        assertSameTenant(shopId, job);
        try {
            const shopifyData = await this.transports.readShopify(shopId, job.entityType, job.entityId);
            const odooData = await this.transports.readOdoo(shopId, job.entityType, job.entityId);
            const hashes = await this.handler.computeHashes(shopId, job.entityType, job.entityId, {
                shopify: shopifyData,
                odoo: odooData,
            });
            const existing = await this.persistence.findEntityLink(shopId, job.entityType, job.entityId);
            if (existing && hashesMatch(existing, hashes.hashShopify, hashes.hashOdoo)) {
                await this.persistence.appendSyncLog({
                    shopId,
                    jobId: job.id,
                    level: "info",
                    code: "E_JOB_SKIP",
                    message: "Idempotent skip: EntityLink hashes unchanged",
                    meta: { entityType: job.entityType, entityId: job.entityId },
                });
                return "skipped";
            }
            if (this.options.dryRun) {
                await this.persistence.appendSyncLog({
                    shopId,
                    jobId: job.id,
                    level: "info",
                    code: "E_JOB_SKIP",
                    message: "Dry-run: write transports not invoked",
                    meta: { entityType: job.entityType, entityId: job.entityId, dryRun: true },
                });
                return "completed";
            }
            const payload = this.handler.buildWritePayload
                ? await this.handler.buildWritePayload(shopId, job.entityType, job.entityId, {
                    shopify: shopifyData,
                    odoo: odooData,
                })
                : {};
            if (payload.shopify !== undefined && this.transports.writeShopify) {
                await this.transports.writeShopify(shopId, job.entityType, job.entityId, payload.shopify);
                if (this.options.writeSpy)
                    this.options.writeSpy.shopifyWrites += 1;
            }
            if (payload.odoo !== undefined && this.transports.writeOdoo) {
                await this.transports.writeOdoo(shopId, job.entityType, job.entityId, payload.odoo);
                if (this.options.writeSpy)
                    this.options.writeSpy.odooWrites += 1;
            }
            await this.persistence.upsertEntityLink({
                shopId,
                entityType: job.entityType,
                shopifyGid: job.entityId,
                odooModel: String(job.payload["odooModel"] ?? "product.product"),
                odooId: String(job.payload["odooId"] ?? job.entityId),
                hashShopify: hashes.hashShopify,
                hashOdoo: hashes.hashOdoo,
                lastSyncedAt: new Date(),
                lastWrittenBy: this.options.lastWrittenBy ?? "sync-engine",
            });
            await this.persistence.appendSyncLog({
                shopId,
                jobId: job.id,
                level: "info",
                message: "Sync job completed",
                meta: { entityType: job.entityType, entityId: job.entityId },
            });
            return "completed";
        }
        catch (err) {
            const message = err instanceof Error ? err.message : "Sync failed";
            await this.persistence.appendSyncLog({
                shopId,
                jobId: job.id,
                level: "error",
                code: err instanceof SyncError ? err.code : "E_UNKNOWN",
                message,
                meta: { entityType: job.entityType, entityId: job.entityId },
            });
            return "failed";
        }
    }
}
//# sourceMappingURL=job-runner.js.map
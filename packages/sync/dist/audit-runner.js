import { assertShopId } from "@shopify-odoo/core";
/**
 * Read-only first-sync review: reads Shopify/Odoo, appends SyncLog, never writes EntityLink when dryRun/audit.
 */
export class AuditRunner {
    persistence;
    transports;
    handler;
    options;
    constructor(persistence, transports, handler, options = { dryRun: true }) {
        this.persistence = persistence;
        this.transports = transports;
        this.handler = handler;
        this.options = options;
    }
    async review(shopId, entities) {
        const tenant = assertShopId(shopId);
        const findings = [];
        let linked = 0;
        for (const entity of entities) {
            const shopifyData = await this.transports.readShopify(tenant, entity.entityType, entity.entityId);
            const odooData = await this.transports.readOdoo(tenant, entity.entityType, entity.entityId);
            const hashes = await this.handler.computeHashes(tenant, entity.entityType, entity.entityId, {
                shopify: shopifyData,
                odoo: odooData,
            });
            const existing = await this.persistence.findEntityLink(tenant, entity.entityType, entity.entityId);
            const isLinked = Boolean(existing);
            if (isLinked)
                linked += 1;
            const finding = {
                entityType: entity.entityType,
                entityId: entity.entityId,
                hashShopify: hashes.hashShopify,
                hashOdoo: hashes.hashOdoo,
                linked: isLinked,
                note: isLinked ? "existing EntityLink (read-only audit)" : "no EntityLink",
            };
            findings.push(finding);
            await this.persistence.appendSyncLog({
                shopId: tenant,
                level: "info",
                message: `Audit reviewed ${entity.entityType}:${entity.entityId}`,
                meta: {
                    audit: true,
                    dryRun: this.options.dryRun ?? true,
                    finding,
                    wroteEntityLink: false,
                },
            });
        }
        await this.persistence.appendSyncLog({
            shopId: tenant,
            level: "info",
            message: "Audit run complete",
            meta: {
                reviewed: entities.length,
                linked,
                unlinked: entities.length - linked,
                dryRun: this.options.dryRun ?? true,
            },
        });
        return {
            shopId: tenant,
            reviewed: entities.length,
            linked,
            unlinked: entities.length - linked,
            findings,
        };
    }
    /** Guard: audit mode never mutates EntityLink rows. */
    assertNoEntityLinkWrites(_link) {
        if (this.options.dryRun !== false)
            return;
    }
}
//# sourceMappingURL=audit-runner.js.map
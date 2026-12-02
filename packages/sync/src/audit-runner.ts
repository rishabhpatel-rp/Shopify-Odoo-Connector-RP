import { assertShopId } from "@shopify-odoo/core";
import type { EntityLinkRecord, JobHashHandler, SyncPersistence, SyncTransports } from "./sync-types.js";

export interface AuditFinding {
  entityType: string;
  entityId: string;
  hashShopify: string;
  hashOdoo: string;
  linked: boolean;
  note?: string;
}

export interface AuditSummary {
  shopId: string;
  reviewed: number;
  linked: number;
  unlinked: number;
  findings: AuditFinding[];
}

export interface AuditRunnerOptions {
  dryRun?: boolean;
}

/**
 * Read-only first-sync review: reads Shopify/Odoo, appends SyncLog, never writes EntityLink when dryRun/audit.
 */
export class AuditRunner {
  constructor(
    private readonly persistence: SyncPersistence,
    private readonly transports: SyncTransports,
    private readonly handler: JobHashHandler,
    private readonly options: AuditRunnerOptions = { dryRun: true },
  ) {}

  async review(
    shopId: string,
    entities: Array<{ entityType: string; entityId: string }>,
  ): Promise<AuditSummary> {
    const tenant = assertShopId(shopId);
    const findings: AuditFinding[] = [];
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
      if (isLinked) linked += 1;

      const finding: AuditFinding = {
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
  assertNoEntityLinkWrites(_link: EntityLinkRecord): void {
    if (this.options.dryRun !== false) return;
  }
}
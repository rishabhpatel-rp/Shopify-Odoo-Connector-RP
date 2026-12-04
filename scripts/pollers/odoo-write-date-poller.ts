import { connect, decryptOdooCredentials } from "@shopify-odoo/odoo-client";
import {
  ODOO_WRITE_DATE_CURSOR_KEY,
  ODOO_WRITE_DATE_ENTITIES,
  isOdooToShopifyDirection,
  newestWriteDate,
  odooWriteDateSince,
  shapeOdooToShopifyPayload,
} from "@shopify-odoo/sync";
import prisma from "../../app/app/db.server.js";

const appDir = new URL("../../app/app/", import.meta.url).pathname;
const CURSOR_LOOKBACK_MS = 24 * 60 * 60 * 1000;

/**
 * Odoo→Shopify `write_date` poller for all Odoo→Shopify entities.
 * Per (shop, entity) cursor persisted in SyncSetting.options.odooWriteDateCursor.
 * Dispatches idempotent `source=schedule` jobs (no fake data; shop-scoped).
 */
async function main(): Promise<void> {
  const { enqueueSyncJob } = await import(appDir + "persistence.server.js");

  const connections = await prisma.odooConnection.findMany({ where: { status: "ok" } });
  for (const conn of connections) {
    const shopId = conn.shopId;
    const creds = decryptOdooCredentials({ shopId, url: conn.url, db: conn.db, username: conn.username, apiKeyEnc: conn.apiKeyEnc });
    const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });

    for (const entity of ODOO_WRITE_DATE_ENTITIES) {
      const setting = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId, entity: entity.settingKey } } });
      if (setting && setting.enabled === false) continue;
      if (!isOdooToShopifyDirection(setting?.direction ?? "odoo_to_shopify")) continue;
      // fulfillment handled by scripts/pollers/fulfillment-poller.ts

      const options = (setting?.options && typeof setting.options === "object" && !Array.isArray(setting.options) ? setting.options : {}) as Record<string, unknown>;
      const key = `${ODOO_WRITE_DATE_CURSOR_KEY}`;
      const storedCursor = typeof options[key] === "string" ? (options[key] as string) : null;
      const sinceOdoo = odooWriteDateSince(storedCursor ?? new Date(Date.now() - CURSOR_LOOKBACK_MS).toISOString());

      const records = await transport.searchRead(entity.odooModel, {
        domain: [["write_date", ">=", sinceOdoo]],
        fields: entity.fields,
        limit: 100,
      });

      let processed = 0;
      for (const rec of records) {
        const entityId = String(rec["id"] ?? "");
        if (entityId === "") continue;
        await enqueueSyncJob({
          shopId,
          entityType: entity.entityType,
          entityId,
          direction: "odoo_to_shopify",
          source: "schedule",
          operation: "upsert",
          payload: shapeOdooToShopifyPayload(entity.entityType, rec),
          idempotencyKey: `odoo-write-date:${shopId}:${entity.entityType}:${entityId}:${String(rec["write_date"] ?? "")}`,
        });
        processed += 1;
      }

      const lastWriteDate = newestWriteDate(records, storedCursor);
      await prisma.syncSetting.upsert({
        where: { shopId_entity: { shopId, entity: entity.settingKey } },
        create: { shopId, entity: entity.settingKey, enabled: setting?.enabled ?? true, direction: setting?.direction ?? "odoo_to_shopify", schedule: setting?.schedule ?? "realtime", options: { ...options, [key]: lastWriteDate } },
        update: { options: { ...options, [key]: lastWriteDate } },
      });

      if (processed > 0) console.log(JSON.stringify({ shopId, entity: entity.entityType, processed, cursor: lastWriteDate }));
    }
  }
}

void main();

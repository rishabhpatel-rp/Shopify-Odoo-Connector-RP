/**
 * Wave E4 schedule reconcile: re-enqueue app-owned `$app` metafield reconcile for linked products.
 * Run on a schedule (cron) alongside `scripts/worker.ts`. Enqueues `source: "schedule"` metafield jobs.
 */
import prisma from "../../app/app/db.server.js";

const appDir = new URL("../../app/app/", import.meta.url).pathname;

async function main(): Promise<void> {
  const { enqueueSyncJob } = await import(appDir + "persistence.server.js");
  const { buildMetafieldScheduleJob, appOwnedSyncedAtValue } = await import("@shopify-odoo/sync");

  const connections = await prisma.odooConnection.findMany({ where: { status: "ok" } });
  const stamp = Date.now();
  let enqueued = 0;

  for (const conn of connections) {
    const shopId = conn.shopId;
    const setting = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId, entity: "metafield" } } });
    const options = (setting?.options && typeof setting.options === "object" && !Array.isArray(setting.options) ? setting.options : {}) as Record<string, unknown>;
    if (setting && setting.enabled === false) continue;
    if (options["direction"] === "disabled") continue;

    const products = await prisma.entityLink.findMany({ where: { shopId, entityType: "product" }, select: { shopifyId: true }, take: 1000 });
    for (const p of products) {
      const body = buildMetafieldScheduleJob({
        direction: "odoo_to_shopify",
        values: [appOwnedSyncedAtValue(p.shopifyId, new Date(stamp).toISOString())],
        entityId: p.shopifyId,
      });
      await enqueueSyncJob({
        shopId,
        entityType: body.entityType,
        entityId: body.entityId,
        direction: body.direction,
        source: body.source,
        payload: body.payload as Record<string, unknown>,
        operation: body.operation,
        idempotencyKey: `metafield-reconcile:${shopId}:${p.shopifyId}:${stamp}`,
      });
      enqueued += 1;
    }
  }

  console.log(JSON.stringify({ level: "info", message: "metafield reconcile scheduled", enqueued }));
}

main().catch((err) => {
  console.error(JSON.stringify({ level: "error", message: "metafield reconcile failed", error: err instanceof Error ? err.message : String(err) }));
  process.exitCode = 1;
});

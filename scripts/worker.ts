/**
 * W0 / R1 worker entrypoint. Run alongside `shopify app dev` (or `make worker`).
 * Requires: DATABASE_URL, Shopify app env (SHOPIFY_API_KEY/SECRET/SHOPIFY_APP_URL),
 * ENCRYPTION_MASTER_KEY, per-shop OdooConnection rows (status=ok), and REDIS_URL
 * for cross-process queue delivery (in-memory fallback only works in-process).
 * Postgres webhook dedupe (WebhookEvent) + SyncJob/SyncLog/EntityLink persistence (R3/R4).
 */
import { runWorker } from "@shopify-odoo/queue";

async function main(): Promise<void> {
  const appDir = new URL("../app/app/", import.meta.url).pathname;
  const { getSyncQueue } = await import(appDir + "webhooks.runtime.server.js");
  const { getHandlerRegistry, dispatchWebhookJobPersisted } = await import(appDir + "sync-runtime.server.js");

  const q = await getSyncQueue();
  const reg = getHandlerRegistry();
  const controller = new AbortController();
  process.on("SIGINT", () => controller.abort());
  process.on("SIGTERM", () => controller.abort());

  await runWorker(q, async (job) => {
    const b = job.body as { source?: string };
    if (b?.source !== "webhook") return;
    await dispatchWebhookJobPersisted(job.body as never, job.shopId, { registry: reg });
  }, { signal: controller.signal });
}

void main();

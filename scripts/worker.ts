/**
 * W0 / R1 worker entrypoint. Run alongside `shopify app dev` (or `make worker`).
 * Requires: DATABASE_URL, Shopify app env (SHOPIFY_API_KEY/SECRET/SHOPIFY_APP_URL),
 * ENCRYPTION_MASTER_KEY, per-shop OdooConnection rows (status=ok), and REDIS_URL
 * for cross-process queue delivery (in-memory fallback only works in-process).
 * Postgres webhook dedupe (WebhookEvent) + SyncJob/SyncLog/EntityLink persistence (R3/R4).
 *
 * Wave C2 / Batch 2: fulfillment poller is wired into this worker as a scheduler.
 * `FULFILLMENT_POLL_INTERVAL_MS` (default 60000; `0`/`off` disables) controls cadence.
 * A run is triggered once at startup and then on each interval; runs never overlap.
 * Standalone one-shot remains available: `make poll-fulfillment`.
 */
import { runWorker } from "@shopify-odoo/queue";
import { fileURLToPath } from "node:url";

export function parseIntervalMs(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "off" || v === "false" || v === "disabled") return 0;
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

async function main(): Promise<void> {
  const appDir = new URL("../app/app/", import.meta.url).pathname;
  const { getSyncQueue } = await import(appDir + "webhooks.runtime.server.js");
  const { getHandlerRegistry, dispatchSyncJobPersisted } = await import(appDir + "sync-runtime.server.js");

  const q = await getSyncQueue();
  const reg = getHandlerRegistry();
  const controller = new AbortController();
  process.on("SIGINT", () => controller.abort());
  process.on("SIGTERM", () => controller.abort());

  // Wave F3: worker heartbeat every 30s (workerId unique).
  const { hostname } = await import("node:os");
  const workerId = `${hostname()}:${process.pid}`;
  const prisma = (await import(appDir + "db.server.js")).default;
  const beat = (status: string): void => {
    void prisma.workerHeartbeat.upsert({
      where: { workerId },
      create: { workerId, status, lastBeatAt: new Date() },
      update: { status, lastBeatAt: new Date() },
    }).catch((err) => {
      console.error(JSON.stringify({
        level: "error",
        message: "worker heartbeat upsert failed",
        workerId,
        error: err instanceof Error ? err.message : String(err),
      }));
    });
  };
  beat("ok");
  const heartbeat = setInterval(() => beat("ok"), 30_000);
  controller.signal.addEventListener("abort", () => { clearInterval(heartbeat); beat("stopped"); });

  // Wave C2 / Batch 2: scheduled fulfillment poller (Odoo stock.picking done → Shopify fulfillment + tracking).
  const fulfillmentIntervalMs = parseIntervalMs(process.env["FULFILLMENT_POLL_INTERVAL_MS"], 60_000);
  let fulfillmentScheduler: NodeJS.Timeout | null = null;
  let fulfillmentRunning = false;
  if (fulfillmentIntervalMs > 0) {
    const { runFulfillmentPollOnce } = await import(new URL("./pollers/fulfillment-poller.js", import.meta.url).pathname);
    const tick = async (): Promise<void> => {
      if (fulfillmentRunning || controller.signal.aborted) return; // never overlap
      fulfillmentRunning = true;
      try {
        const r = await runFulfillmentPollOnce();
        console.log(JSON.stringify({ level: "info", message: "fulfillment poll tick", ...r }));
      } catch (err) {
        console.error(JSON.stringify({ level: "error", message: "fulfillment poll tick failed", error: err instanceof Error ? err.message : String(err) }));
      } finally {
        fulfillmentRunning = false;
      }
    };
    // kick once at startup (non-blocking), then schedule.
    void tick();
    fulfillmentScheduler = setInterval(() => { void tick(); }, fulfillmentIntervalMs);
    controller.signal.addEventListener("abort", () => { if (fulfillmentScheduler) clearInterval(fulfillmentScheduler); });
  }

  // Sync schedule enforcement: periodic scheduler reads SyncSetting.schedule and enqueues reconciliation.
  const scheduleTickMs = parseIntervalMs(process.env["SCHEDULE_TICK_MS"], 60_000);
  let scheduler: NodeJS.Timeout | null = null;
  let scheduleRunning = false;
  if (scheduleTickMs > 0) {
    const { isScheduleDue, normalizeSchedule, scheduleIntervalMs } = await import("@shopify-odoo/sync");
    const { enqueueSyncJob } = await import(appDir + "persistence.server.js");
    const scheduleTick = async (): Promise<void> => {
      if (scheduleRunning || controller.signal.aborted) return;
      scheduleRunning = true;
      try {
        const settings = await prisma.syncSetting.findMany({ where: { enabled: true } });
        for (const s of settings) {
          const sched = normalizeSchedule(s.schedule);
          if (scheduleIntervalMs(sched) === null) continue; // realtime/manual not scheduler-driven
          const opts = (s.options && typeof s.options === "object" && !Array.isArray(s.options) ? s.options : {}) as Record<string, unknown>;
          const last = typeof opts["lastScheduledAt"] === "string" ? (opts["lastScheduledAt"] as string) : null;
          if (!isScheduleDue(sched, last)) continue;
          // re-sync known records for this shop+entity (payload hydrated by worker dispatch)
          const links = await prisma.entityLink.findMany({ where: { shopId: s.shopId, entityType: s.entity }, take: 500 });
          const stamp = Date.now();
          for (const l of links) {
            await enqueueSyncJob({
              shopId: s.shopId, entityType: l.entityType, entityId: l.shopifyId, direction: s.direction,
              source: "schedule", payload: { direction: s.direction, shopifyGid: l.shopifyId, odooId: l.odooId },
              operation: "upsert", idempotencyKey: `schedule:${s.shopId}:${l.entityType}:${l.shopifyId}:${stamp}`,
            });
          }
          await prisma.syncSetting.update({ where: { id: s.id }, data: { options: { ...opts, lastScheduledAt: new Date().toISOString() } } });
          console.log(JSON.stringify({ level: "info", message: "schedule tick enqueued", shopId: s.shopId, entity: s.entity, schedule: sched, count: links.length }));
        }
      } catch (err) {
        console.error(JSON.stringify({ level: "error", message: "schedule tick failed", error: err instanceof Error ? err.message : String(err) }));
      } finally { scheduleRunning = false; }
    };
    void scheduleTick();
    scheduler = setInterval(() => { void scheduleTick(); }, scheduleTickMs);
    controller.signal.addEventListener("abort", () => { if (scheduler) clearInterval(scheduler); });
  }

  // Wave A3: process ALL sources (no webhook-only filter).
  await runWorker(q, async (job) => {
    // Wave A3: process ALL sources (no webhook-only filter).
    await dispatchSyncJobPersisted(job.body as never, job.shopId, { registry: reg });
  }, { signal: controller.signal });
}

// Run only when executed directly; allow `parseIntervalMs` import in tests.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  void main();
}


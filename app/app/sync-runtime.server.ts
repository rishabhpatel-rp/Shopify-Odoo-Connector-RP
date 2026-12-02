import { connect, decryptOdooCredentials, type StoredOdooConnection } from "@shopify-odoo/odoo-client";
import {
  EntityHandlerRegistry,
  odooSyncPortFromTransport,
  shopifySyncPortFromAdmin,
  dispatchWebhookJob,
  type HandlerContext,
  type SyncEntityType,
  type WebhookJobBody,
  type DispatchDeps,
  productHandler, inventoryHandler, customerHandler, orderHandler, fulfillmentHandler, refundHandler, payoutHandler,
  metafieldHandler, metaobjectHandler, b2bHandler, lotHandler, crmHandler,
} from "@shopify-odoo/sync";
import prisma from "./db.server";
import { unauthenticated } from "./shopify.server";
import {
  loadConnectorSyncSettings,
  recordSyncJobPending,
  markSyncJobRunning,
  finishSyncJob,
  appendSyncLog,
  upsertEntityLink,
  loadSyncMappings,
} from "./persistence.server";

let registry: EntityHandlerRegistry | null = null;

/** Default registry wiring all Phase-4/5/6/7 handlers (W1–W8 live correctness is handler-side). */
export function getHandlerRegistry(): EntityHandlerRegistry {
  if (registry) return registry;
  registry = new EntityHandlerRegistry([
    productHandler, inventoryHandler, customerHandler, orderHandler, fulfillmentHandler, refundHandler, payoutHandler,
    metafieldHandler, metaobjectHandler, b2bHandler, lotHandler, crmHandler,
  ]);
  return registry;
}

export interface OdooConnectionRow {
  shopId: string; url: string; db: string; username: string; apiKeyEnc: string; status: string;
}

/** Resolve + decrypt a shop's Odoo connection (multi-tenant; never logs secrets). */
export async function resolveOdooStoredConnection(shopId: string): Promise<StoredOdooConnection | null> {
  const row = await prisma.odooConnection.findFirst({ where: { shopId, status: "ok" }, orderBy: { updatedAt: "desc" } });
  if (!row) return null;
  return { shopId: row.shopId, url: row.url, db: row.db, username: row.username, apiKeyEnc: row.apiKeyEnc };
}

/** W0 context factory: decrypted Odoo transport + Shopify admin + settings + log. */
export async function buildHandlerContext(shopId: string, _entityType: SyncEntityType, opts: { dryRun?: boolean; jobId?: string } = {}): Promise<HandlerContext> {
  const stored = await resolveOdooStoredConnection(shopId);
  if (!stored) throw new Error(`E_ODOO_CONFIG: no Odoo connection for shop ${shopId}`);
  const creds = decryptOdooCredentials(stored);
  const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });
  const { admin } = await unauthenticated.admin(shopId);
  // R2: per-shop SyncSetting rows layered on DEFAULT_SYNC_SETTINGS (no rows → defaults).
  const settings = await loadConnectorSyncSettings(shopId);
  // R6/R7: per-shop mapping rows.
  const mappings = await loadSyncMappings(shopId);
  return {
    shopId,
    dryRun: opts.dryRun ?? false,
    settings,
    mappings,
    odoo: odooSyncPortFromTransport(transport),
    shopify: shopifySyncPortFromAdmin(admin as never),
    log: (level, message, meta) => {
      // NEVER log secrets/PII (redacted upstream). No raw bodies here. R3: persist SyncLog.
      console.log(JSON.stringify({ level, shopId, message, ...(meta ? { meta } : {}) }));
      void appendSyncLog({ shopId, jobId: opts.jobId ?? null, level, message, meta: meta ?? {} });
    },
  };
}

export type { OdooConnectionRow as _OdooConnectionRow };

/**
 * R3: webhook → persisted SyncJob → dispatch → SyncLog + EntityLink + job status.
 * SyncJob is idempotent on `idempotencyKey`; throws to nack on handler error.
 */
export async function dispatchWebhookJobPersisted(
  body: WebhookJobBody,
  shopId: string,
  deps: { registry: DispatchDeps["registry"] },
): Promise<void> {
  const idempotencyKey = `webhook:${shopId}:${body.entityType}:${body.entityId}:${body.webhookId}`;
  const job = await recordSyncJobPending({
    shopId,
    entityType: body.entityType,
    entityId: body.entityId,
    direction: "bidirectional",
    source: "webhook",
    idempotencyKey,
    payload: body.payload,
  });
  await markSyncJobRunning(job.id);
  try {
    const outcome = await dispatchWebhookJob(body, shopId, {
      registry: deps.registry,
      contextFactory: (s, entityType) => buildHandlerContext(s, entityType, { jobId: job.id }),
    });
    await finishSyncJob(job.id, true);
    await appendSyncLog({
      shopId, jobId: job.id, level: "info",
      message: `webhook ${body.topic} ${body.entityType} ${body.entityId} ok`,
      entity: body.entityType, entityId: body.entityId,
      meta: { webhookId: body.webhookId, writesApplied: outcome.result?.writesApplied ?? 0 },
    });
    await upsertEntityLink({
      shopId, entityType: body.entityType, shopifyId: body.entityId, status: "pending",
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await finishSyncJob(job.id, false, msg);
    await appendSyncLog({
      shopId, jobId: job.id, level: "error",
      message: `webhook ${body.topic} ${body.entityType} ${body.entityId} failed: ${msg}`,
      entity: body.entityType, entityId: body.entityId, meta: { webhookId: body.webhookId },
    });
    throw err;
  }
}

/** Drain currently-queued sync jobs once → dispatch to handlers. W0. (Live worker = runWorker loop.) */
export async function drainSyncOnce(opts: { maxJobs?: number } = {}): Promise<{ processed: number; acked: number; nacked: number }> {
  const { drainQueue } = await import("@shopify-odoo/queue");
  const { getSyncQueue } = await import("./webhooks.runtime.server.js");
  const q = await getSyncQueue();
  const reg = getHandlerRegistry();
  return drainQueue(q, async (job) => {
    const b = job.body as { source?: string };
    if (b?.source !== "webhook") return; // ignore non-webhook jobs
    await dispatchWebhookJobPersisted(job.body as WebhookJobBody, job.shopId, { registry: reg });
  }, { maxJobs: opts.maxJobs ?? 1000 });
}

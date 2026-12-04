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
  type SyncQueueJobBody,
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
  findEntityLink,
} from "./persistence.server";
export { enqueueSyncJob } from "./persistence.server";
import { enqueueSyncJob } from "./persistence.server";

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
  companyId?: number | null;
}

/** Resolve + decrypt a shop's Odoo connection (multi-tenant; never logs secrets). */
export async function resolveOdooStoredConnection(shopId: string): Promise<(StoredOdooConnection & { companyId?: number | null }) | null> {
  const row = await prisma.odooConnection.findFirst({ where: { shopId, status: "ok" }, orderBy: { updatedAt: "desc" } });
  if (!row) return null;
  return { shopId: row.shopId, url: row.url, db: row.db, username: row.username, apiKeyEnc: row.apiKeyEnc, companyId: row.companyId ?? null };
}

/** W0 context factory: decrypted Odoo transport + Shopify admin + settings + log. */
export async function buildHandlerContext(shopId: string, _entityType: SyncEntityType, opts: { dryRun?: boolean; jobId?: string } = {}): Promise<HandlerContext> {
  const stored = await resolveOdooStoredConnection(shopId);
  if (!stored) throw new Error(`E_ODOO_CONFIG: no Odoo connection for shop ${shopId}`);
  const creds = decryptOdooCredentials(stored);
  const { transport, capabilities } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });
  const { admin } = await unauthenticated.admin(shopId);
  // R2: per-shop SyncSetting rows layered on DEFAULT_SYNC_SETTINGS (no rows → defaults).
  const settings = await loadConnectorSyncSettings(shopId);
  // R6/R7: per-shop mapping rows.
  const mappings = await loadSyncMappings(shopId);
  // Wave E2: per-shop rule sets for this entity (order|product); passed to rules engine.
  const ruleRows = await prisma.ruleSet.findMany({
    where: { shopId, enabled: true, entity: _entityType },
    orderBy: { priority: "asc" },
  });
  const rules = ruleRows.map((r) => {
    const def = (r.definition && typeof r.definition === "object" && !Array.isArray(r.definition) ? r.definition : {}) as Record<string, unknown>;
    return {
      name: r.name,
      enabled: r.enabled,
      priority: r.priority,
      conditions: (def["conditions"] ?? { and: [] }) as never,
      actions: (Array.isArray(def["actions"]) ? def["actions"] : []) as never,
    };
  });
  return {
    shopId,
    dryRun: opts.dryRun ?? false,
    settings,
    mappings,
    rules,
    // Phase 10 multi-company: scope this shop's Odoo work to its company; no cross-company contamination.
    companyId: stored.companyId ?? null,
    odoo: odooSyncPortFromTransport(transport, capabilities.major ?? undefined, stored.companyId ?? null),
    shopify: shopifySyncPortFromAdmin(admin as never),
    // Wave C1: shop-scoped EntityLink resolution before Odoo writes (e.g. refund → order/invoice).
    resolveEntityLink: async (entityType, shopifyGid) => {
      const link = await findEntityLink(shopId, entityType, shopifyGid);
      return link ? { odooModel: link.odooModel, odooId: link.odooId } : null;
    },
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


/** Wave A3: reconstruct full handler payload for manual/schedule/retry (product/order/customer). */
async function hydratePayload(body: SyncQueueJobBody, shopId: string): Promise<SyncQueueJobBody> {
  const { hydrateSyncJobPayload } = await import("./hydrate-payload.server.js");
  return hydrateSyncJobPayload(body, shopId);
}

/** Wave A3: dispatch ANY source → mark running → SyncLog → EntityLink → finish; rethrow for nack. */
export async function dispatchSyncJobPersisted(
  body: SyncQueueJobBody,
  shopId: string,
  deps: { registry: DispatchDeps["registry"] },
): Promise<void> {
  const { dispatchSyncJobBody } = await import("@shopify-odoo/sync");
  const syncJobId = body.syncJobId;
  const idempotencyKey = `sync:${shopId}:${body.source}:${body.entityType}:${body.entityId}:${body.webhookId ?? body.operation ?? ""}`;
  let jobId = syncJobId;
  if (!jobId) {
    const job = await recordSyncJobPending({
      shopId, entityType: body.entityType, entityId: body.entityId, direction: body.direction ?? "bidirectional",
      source: body.source, idempotencyKey, payload: body.payload,
    });
    jobId = job.id;
  }
  await markSyncJobRunning(jobId);
  try {
    // Wave E6: historical import → resumable processImport (not an entity handler).
    if (body.entityType === "import") {
      await runImportStep(shopId, body, jobId);
      await finishSyncJob(jobId, true);
      await appendSyncLog({ shopId, jobId, level: "info", message: "import step ok", entity: "import", entityId: body.entityId, meta: { source: body.source } });
      return;
    }
    // Wave A4.3: audit job → real read-only AuditRunner (no writes); not an entity handler.
    if (body.entityType === "audit") {
      await appendSyncLog({ shopId, jobId, level: "info", message: "audit read-only job received", entity: "audit", entityId: body.entityId, meta: { source: body.source } });
      const runId = String((body.payload && typeof body.payload === "object" ? (body.payload as Record<string, unknown>)["runId"] : undefined) ?? body.entityId);
      const { runAudit } = await import("./audit.server.js");
      await runAudit(shopId, runId);
      await finishSyncJob(jobId, true);
      return;
    }
    // Wave E3: matching job → run score matcher (not an entity handler).
    if (body.entityType === "matching") {
      const { runMatching } = await import("./matching.server.js");
      const count = await runMatching(shopId, String((body.payload && typeof body.payload === "object" ? (body.payload as Record<string, unknown>)["entity"] : undefined) ?? "product"));
      await finishSyncJob(jobId, true);
      await appendSyncLog({ shopId, jobId, level: "info", message: `matching run complete: ${count} candidates`, entity: "matching", entityId: body.entityId, meta: { source: body.source, count } });
      return;
    }
    // Wave E2 + schedule enforcement: read per-shop SyncSetting; suppress when disabled or manual-only.
    const { shouldProcessSource, normalizeSchedule } = await import("@shopify-odoo/sync");
    const setting = await prisma.syncSetting.findFirst({ where: { shopId, entity: body.entityType } });
    const schedule = normalizeSchedule(setting?.schedule ?? "realtime");
    const enabled = setting ? setting.enabled : true;
    if (!shouldProcessSource({ enabled, schedule, source: body.source })) {
      await finishSyncJob(jobId, true);
      await appendSyncLog({ shopId, jobId, level: "info", message: `schedule skip ${body.entityType} (enabled=${enabled} schedule=${schedule} source=${body.source})`, entity: body.entityType, entityId: body.entityId, meta: { source: body.source, schedule } });
      return;
    }
    const outcome = await dispatchSyncJobBody(await hydratePayload(body, shopId), shopId, {
      registry: deps.registry,
      contextFactory: (s, entityType, opts) => buildHandlerContext(s, entityType, { jobId, dryRun: opts?.dryRun === true }),
    });
    await finishSyncJob(jobId, true);
    await appendSyncLog({
      shopId, jobId, level: "info",
      message: `${body.source} ${body.topic ?? body.operation ?? ""} ${body.entityType} ${body.entityId} ok`.trim(),
      entity: body.entityType, entityId: body.entityId,
      meta: { source: body.source, writesApplied: outcome.result?.writesApplied ?? 0 },
    });
    // Wave A3: persist real Odoo ids from the handler result (not just a pending placeholder).
    const result = outcome.result;
    await upsertEntityLink({
      shopId,
      entityType: body.entityType,
      shopifyId: body.entityId,
      status: result?.odooId != null ? "ok" : "pending",
      ...(result?.odooModel ? { odooModel: result.odooModel } : {}),
      ...(result?.odooId != null ? { odooId: result.odooId } : {}),
    });
    // Wave E4: on product sync, enqueue app-owned `$app` metafield reconcile when metafield sync is enabled.
    if (body.entityType === "product") await chainMetafieldReconcile(shopId, body.entityId);
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    await finishSyncJob(jobId, false, msg);
    await appendSyncLog({ shopId, jobId, level: "error", message: `${body.source} ${body.entityType} ${body.entityId} failed: ${msg}`, entity: body.entityType, entityId: body.entityId, meta: { source: body.source } });
    // Phase 9 X6 alerts wiring: best-effort, never breaks sync; no secrets/PII.
    try {
      const { emitSyncFailureAlert } = await import("./alerts.server.js");
      await emitSyncFailureAlert({ shopId, entityType: body.entityType, entityId: body.entityId, jobId, error: msg });
    } catch { /* alerting must not mask the original error */ }
    throw err;
  }
}

/** Wave E6: run one resumable import step (checkpoints persisted by PrismaImportStore). */
async function runImportStep(shopId: string, body: SyncQueueJobBody, _jobId: string): Promise<void> {
  const { processImport, jsonlFetchPageFactory } = await import("@shopify-odoo/sync");
  const { PrismaImportStore } = await import("./import-store.server.js");
  const { shopifyFetchPage, applyImportItem } = await import("./import-fetch.server.js");

  const payload = (body.payload && typeof body.payload === "object" ? body.payload : {}) as Record<string, unknown>;
  const runId = String(payload["runId"] ?? body.entityId);
  const mode = typeof payload["mode"] === "string" ? payload["mode"] : "start";
  const store = new PrismaImportStore(shopId);

  // Wave E6 Bulk Operations (async JSONL): start bulk op → re-enqueue poll → download + processImport.
  if (mode === "bulk" || mode === "bulk-start" || mode === "bulk-poll") {
    const { startBulkOperation, getBulkOperation } = await import("./bulk-import.server.js");
    const entity = (payload["entity"] === "order" || payload["entity"] === "customer" ? payload["entity"] : "product") as "product" | "order" | "customer";
    const reenqueue = async (m: string): Promise<void> => {
      await enqueueSyncJob({ shopId, entityType: "import", entityId: runId, direction: "shopify_to_odoo", source: "schedule", payload: { ...payload, mode: m, runId }, operation: "import", idempotencyKey: `import:${shopId}:${runId}:${m}:${Date.now()}` });
    };
    if (mode === "bulk" || mode === "bulk-start") {
      const op = await startBulkOperation(shopId, entity);
      const cur = await store.load(shopId, runId);
      if (cur) await store.save({ ...cur, status: "running", range: { ...cur.range, bulkOperationId: op.id, bulkStatus: op.status } });
      await reenqueue("bulk-poll");
      return;
    }
    // bulk-poll
    const cur = await store.load(shopId, runId);
    const opId = typeof cur?.range?.["bulkOperationId"] === "string" ? (cur.range["bulkOperationId"] as string) : "";
    const op = opId ? await getBulkOperation(shopId, opId) : null;
    if (op && op.status === "COMPLETED" && op.url) {
      const jsonl = await (await fetch(op.url)).text();
      const fetchPage = jsonlFetchPageFactory(jsonl);
      if (cur) await store.save({ ...cur, range: { ...cur.range, bulkStatus: op.status, objectCount: op.objectCount ?? null } });
      await processImport(shopId, runId, { store, fetchPage, apply: applyImportItem }, { pageSize: 100 });
      return;
    }
    if (op && (op.status === "FAILED" || op.status === "CANCELED" || op.status === "EXPIRED")) {
      if (cur) await store.save({ ...cur, status: "failed", range: { ...cur.range, bulkStatus: op.status, bulkError: op.errorCode ?? null } });
      return;
    }
    // still running → re-enqueue poll
    if (cur) await store.save({ ...cur, range: { ...cur.range, bulkStatus: op?.status ?? "RUNNING" } });
    await reenqueue("bulk-poll");
    return;
  }

  // Bulk Operations JSONL source (resumable by line cursor) OR cursor-paginated Shopify GraphQL.
  let fetchPage: (shopId: string, entity: string, cursor: string | null, pageSize: number) => Promise<{ items: { id: string; payload: unknown }[]; nextCursor: string | null }>;
  const bulkJsonl = typeof payload["bulkJsonl"] === "string" ? (payload["bulkJsonl"] as string) : null;
  const bulkJsonlUrl = typeof payload["bulkJsonlUrl"] === "string" ? (payload["bulkJsonlUrl"] as string) : null;
  if (bulkJsonl) {
    fetchPage = jsonlFetchPageFactory(bulkJsonl);
  } else if (bulkJsonlUrl) {
    const jsonl = await (await fetch(bulkJsonlUrl)).text();
    fetchPage = jsonlFetchPageFactory(jsonl);
  } else {
    fetchPage = shopifyFetchPage;
  }

  await processImport(shopId, runId, { store, fetchPage, apply: applyImportItem }, { pageSize: 100 });
}

/** Wave E4: enqueue app-owned `$app.odoo_synced_at` metafield reconcile after a product sync (mappings/settings permitting). */
async function chainMetafieldReconcile(shopId: string, productGid: string): Promise<void> {
  try {
    const settings = await loadConnectorSyncSettings(shopId);
    if (!settings.metafield?.enabled || settings.metafield.direction === "disabled") return;
    const { buildMetafieldScheduleJob, appOwnedSyncedAtValue } = await import("@shopify-odoo/sync");
    const body = buildMetafieldScheduleJob({
      direction: "odoo_to_shopify",
      values: [appOwnedSyncedAtValue(productGid, new Date().toISOString())],
      entityId: productGid,
    });
    await enqueueSyncJob({
      shopId,
      entityType: body.entityType,
      entityId: body.entityId,
      direction: body.direction,
      source: body.source,
      payload: body.payload as Record<string, unknown>,
      operation: body.operation,
      idempotencyKey: `metafield-reconcile:${shopId}:${productGid}:${Date.now()}`,
    });
  } catch (err) {
    // Metafield reconcile must never fail the product sync.
    console.warn(JSON.stringify({ level: "warn", shopId, message: "metafield reconcile chaining failed", error: err instanceof Error ? err.message : String(err) }));
  }
}

/** Back-compat alias (plan B1 referenced dispatchWebhookJobPersisted). */
export const dispatchWebhookJobPersisted2 = dispatchSyncJobPersisted;

/** Drain currently-queued sync jobs once → dispatch to handlers. W0. (Live worker = runWorker loop.) */
export async function drainSyncOnce(opts: { maxJobs?: number } = {}): Promise<{ processed: number; acked: number; nacked: number }> {
  const { drainQueue } = await import("@shopify-odoo/queue");
  const { getSyncQueue } = await import("./webhooks.runtime.server.js");
  const q = await getSyncQueue();
  const reg = getHandlerRegistry();
  return drainQueue(q, async (job) => {
    // Wave A3: process ALL sources (no webhook-only filter).
    await dispatchSyncJobPersisted(job.body as unknown as SyncQueueJobBody, job.shopId, { registry: reg });
  }, { maxJobs: opts.maxJobs ?? 1000 });
}

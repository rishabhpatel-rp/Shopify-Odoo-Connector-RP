import type {
  ConnectorSyncSettings,
  EntitySyncSettings,
  SyncDirection,
} from "@shopify-odoo/sync";
import { DEFAULT_SYNC_SETTINGS } from "@shopify-odoo/sync";
import type { SyncLogLevel, SyncJobSource } from "@prisma/client";
import prisma from "./db.server";

/** UI stores `both`; sync engine uses `bidirectional`. Unknown → fall back to default. */
export function normalizeDirection(value: string | null | undefined, fallback: SyncDirection): SyncDirection {
  if (value === "both" || value === "bidirectional") return "bidirectional";
  if (value === "shopify_to_odoo" || value === "odoo_to_shopify" || value === "disabled") return value;
  return fallback;
}

/** Map a `SyncSetting.entity` key to a `ConnectorSyncSettings` key. */
function settingKeyFor(entity: string): keyof ConnectorSyncSettings | null {
  switch (entity) {
    case "product": return "product";
    case "inventory": return "inventory";
    case "order": return "order";
    case "customer": return "customer";
    case "fulfillment": return "fulfillment";
    case "refund": return "refund";
    case "payout": return "payout";
    case "metafield": return "metafield";
    case "metaobject": return "metaobject";
    case "b2b": return "b2b";
    case "lot": return "lot";
    case "crm": return "crm";
    default: return null;
  }
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * R2: load per-shop `SyncSetting` rows into `ConnectorSyncSettings`, layered on
 * `DEFAULT_SYNC_SETTINGS`. No DB rows → defaults. Per-entity `options` JSON is merged.
 */
export async function loadConnectorSyncSettings(shopId: string): Promise<ConnectorSyncSettings> {
  const rows = await prisma.syncSetting.findMany({ where: { shopId } });
  // Deep clone defaults so callers can't mutate the shared constant.
  const settings = structuredClone(DEFAULT_SYNC_SETTINGS) as ConnectorSyncSettings;

  for (const row of rows) {
    const key = settingKeyFor(row.entity);
    if (!key) continue;
    const current = settings[key] as EntitySyncSettings & Record<string, unknown>;
    const merged: EntitySyncSettings & Record<string, unknown> = {
      ...current,
      enabled: row.enabled,
      direction: normalizeDirection(row.direction, current.direction),
    };
    if (isObject(row.options)) {
      for (const [k, v] of Object.entries(row.options)) {
        if (k === "enabled" || k === "direction") continue; // top-level columns win
        merged[k] = v;
      }
    }
    (settings as unknown as Record<string, unknown>)[key] = merged;
  }

  return settings;
}

/** Odoo model for an entity type (for EntityLink; not a claim the Odoo id is reconciled). */
export function odooModelFor(entityType: string): string {
  switch (entityType) {
    case "product": return "product.template";
    case "inventory": return "stock.quant";
    case "customer": return "res.partner";
    case "order": return "sale.order";
    case "fulfillment": return "stock.picking";
    case "refund": return "sale.order";
    case "payout": return "account.move";
    case "metafield": return "ir.model";
    case "metaobject": return "ir.model";
    case "b2b_company": return "res.partner";
    case "lot": return "stock.lot";
    case "crm_lead": return "crm.lead";
    default: return "unknown";
  }
}

/** R3: create a pending `SyncJob` row for a webhook; idempotent on `idempotencyKey`. */
export async function recordSyncJobPending(input: {
  shopId: string;
  entityType: string;
  entityId: string;
  direction: string;
  source?: SyncJobSource;
  idempotencyKey: string;
  payload: unknown;
}): Promise<{ id: string }> {
  const data = {
    shopId: input.shopId,
    entityType: input.entityType,
    entityId: input.entityId,
    direction: input.direction,
    status: "pending",
    source: (input.source ?? "webhook") as SyncJobSource,
    idempotencyKey: input.idempotencyKey,
    payload: (isObject(input.payload) ? input.payload : {}) as object,
  };
  const existing = await prisma.syncJob.findUnique({ where: { idempotencyKey: input.idempotencyKey } });
  if (existing) return { id: existing.id };
  const job = await prisma.syncJob.create({ data });
  return { id: job.id };
}

/** R3: mark job running. */
export async function markSyncJobRunning(jobId: string): Promise<void> {
  await prisma.syncJob.update({
    where: { id: jobId },
    data: { status: "running", attempts: { increment: 1 }, startedAt: new Date() },
  });
}

/** R3: mark job completed/failed + lastError. */
export async function finishSyncJob(jobId: string, ok: boolean, error?: string | null): Promise<void> {
  await prisma.syncJob.update({
    where: { id: jobId },
    data: {
      status: ok ? "completed" : "failed",
      finishedAt: new Date(),
      ...(error !== undefined ? { error, lastError: error } : {}),
    },
  });
}

/** R3: append a `SyncLog` row (never secrets/PII; caller redacts). */
export async function appendSyncLog(input: {
  shopId: string;
  jobId?: string | null;
  level: SyncLogLevel;
  message: string;
  entity?: string | null;
  entityId?: string | null;
  code?: string | null;
  meta?: Record<string, unknown>;
}): Promise<void> {
  await prisma.syncLog.create({
    data: {
      shopId: input.shopId,
      jobId: input.jobId ?? null,
      level: input.level,
      message: input.message,
      entity: input.entity ?? null,
      entityId: input.entityId ?? null,
      code: input.code ?? null,
      meta: (input.meta ?? {}) as object,
      detail: (input.meta ?? {}) as object,
    },
  });
}

/**
 * R3: upsert `EntityLink` keyed by `(shopId, entityType, shopifyId)`.
 * `odooId` is only reconciled when known. Until then a `pending` link is recorded
 * with `odooId` defaulting to the Shopify id purely to satisfy the NOT NULL +
 * `(shopId, entityType, odooModel, odooId)` unique constraint; `status` stays
 * `pending` (not `ok`) so nothing claims a verified Odoo link.
 */
export async function upsertEntityLink(input: {
  shopId: string;
  entityType: string;
  shopifyId: string;
  odooModel?: string;
  odooId?: string | null;
  status?: string;
  lastWrittenBy?: string;
}): Promise<void> {
  const odooModel = input.odooModel ?? odooModelFor(input.entityType);
  const existing = await prisma.entityLink.findUnique({
    where: { shopId_entityType_shopifyId: { shopId: input.shopId, entityType: input.entityType, shopifyId: input.shopifyId } },
  });
  const status = input.status ?? (existing?.status === "ok" ? "ok" : "pending");
  if (existing) {
    await prisma.entityLink.update({
      where: { id: existing.id },
      data: {
        status,
        lastSyncedAt: new Date(),
        ...(input.odooModel ? { odooModel } : {}),
        ...(input.odooId != null ? { odooId: input.odooId, shopifyGid: input.shopifyId } : {}),
        ...(input.lastWrittenBy ? { lastWrittenBy: input.lastWrittenBy } : {}),
      },
    });
    return;
  }
  await prisma.entityLink.create({
    data: {
      shopId: input.shopId,
      entityType: input.entityType,
      shopifyId: input.shopifyId,
      shopifyGid: input.shopifyId,
      odooModel,
      odooId: input.odooId ?? input.shopifyId,
      status,
      lastSyncedAt: new Date(),
      ...(input.lastWrittenBy ? { lastWrittenBy: input.lastWrittenBy } : {}),
    },
  });
}

/** R6/R7: per-shop mapping rows as plain `SyncMappings` for `HandlerContext`. */
export async function loadSyncMappings(shopId: string): Promise<{
  tax: Array<{ shopifyTaxName: string; odooTaxId: number; enabled: boolean }>;
  shipping: Array<{ shopifyShippingHandle: string; odooCarrierId: number; enabled: boolean }>;
  payment: Array<{ gateway: string; odooJournalId: number; enabled: boolean }>;
  location: Array<{ shopifyLocationId: string; odooWarehouseId: number; enabled: boolean }>;
  journal: Array<{ gateway: string; odooJournalId: number; enabled: boolean }>;
  pricelist: Array<{ marketOrCatalog: string; odooPricelistId: number; enabled: boolean }>;
}> {
  const [tax, shipping, payment, location, journal, pricelist] = await Promise.all([
    prisma.taxMapping.findMany({ where: { shopId } }),
    prisma.shippingMapping.findMany({ where: { shopId } }),
    prisma.paymentMapping.findMany({ where: { shopId } }),
    prisma.locationMapping.findMany({ where: { shopId } }),
    prisma.journalMapping.findMany({ where: { shopId } }),
    prisma.pricelistMapping.findMany({ where: { shopId } }),
  ]);
  return {
    tax: tax.map((r) => ({ shopifyTaxName: r.shopifyTaxName, odooTaxId: r.odooTaxId, enabled: r.enabled })),
    shipping: shipping.map((r) => ({ shopifyShippingHandle: r.shopifyShippingHandle, odooCarrierId: r.odooCarrierId, enabled: r.enabled })),
    payment: payment.map((r) => ({ gateway: r.gateway, odooJournalId: r.odooJournalId, enabled: r.enabled })),
    location: location.map((r) => ({ shopifyLocationId: r.shopifyLocationId, odooWarehouseId: r.odooWarehouseId, enabled: r.enabled })),
    journal: journal.map((r) => ({ gateway: r.gateway, odooJournalId: r.odooJournalId, enabled: r.enabled })),
    pricelist: pricelist.map((r) => ({ marketOrCatalog: r.marketOrCatalog, odooPricelistId: r.odooPricelistId, enabled: r.enabled })),
  };
}


/** Wave A2: persist pending SyncJob + enqueue to Redis queue. Single path for all sources. */
export async function enqueueSyncJob(input: {
  shopId: string;
  entityType: string;
  entityId: string;
  direction: string;
  source: SyncJobSource;
  payload?: Record<string, unknown>;
  topic?: string;
  webhookId?: string;
  operation?: string;
  idempotencyKey: string;
  /** C3.2 dry-run payout etc.: handler runs with ctx.dryRun=true. */
  dryRun?: boolean;
}): Promise<{ syncJobId: string; queueJobId: string }> {
  const { getSyncQueue } = await import("./webhooks.runtime.server.js");
  const rec = await recordSyncJobPending({
    shopId: input.shopId,
    entityType: input.entityType,
    entityId: input.entityId,
    direction: input.direction,
    source: input.source,
    idempotencyKey: input.idempotencyKey,
    payload: input.payload ?? {},
  });
  const q = await getSyncQueue();
  const body = {
    source: input.source,
    entityType: input.entityType,
    entityId: input.entityId,
    direction: input.direction,
    payload: input.payload ?? {},
    syncJobId: rec.id,
    ...(input.topic ? { topic: input.topic } : {}),
    ...(input.webhookId ? { webhookId: input.webhookId } : {}),
    ...(input.operation ? { operation: input.operation } : {}),
    ...(input.dryRun ? { dryRun: true } : {}),
  };
  const queueJobId = await q.enqueue({ shopId: input.shopId, body, serializationKey: `${input.shopId}:${input.entityType}:${input.entityId}` });
  return { syncJobId: rec.id, queueJobId };
}

/** Wave B2: findEntityLink(shopId, entityType, shopifyGid). */
export async function findEntityLink(shopId: string, entityType: string, shopifyGid: string) {
  return prisma.entityLink.findUnique({ where: { shopId_entityType_shopifyId: { shopId, entityType, shopifyId: shopifyGid } } });
}

// (Wave A2 enqueueSyncJob above; Wave B2 findEntityLink below.)

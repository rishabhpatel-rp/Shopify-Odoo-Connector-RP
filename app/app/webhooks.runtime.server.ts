import type { WebhookDedupeStore, WebhookJobQueue, WebhookSink } from "@shopify-odoo/sync";
import { createJobQueue, type JobQueue } from "@shopify-odoo/queue";
import prisma from "./db.server";

/**
 * W0 webhook runtime. Real job queue (Redis when REDIS_URL, in-memory otherwise).
 * R4: Postgres-backed dedupe (`WebhookEvent.scopedDedupeKey` unique) replaces the
 * in-memory `Set` that reset on restart and produced duplicate jobs.
 */

/** P2002 unique-violation code from Prisma. */
const PRISMA_UNIQUE_VIOLATION = "P2002";

function eventKeyFromScoped(scopedDedupeKey: string, shopId: string): string {
  return scopedDedupeKey.startsWith(`${shopId}:`) ? scopedDedupeKey.slice(shopId.length + 1) : scopedDedupeKey;
}

/** R4: atomic `seenOrRecord` in Postgres. Returns true if already seen. */
export const postgresDedupe: WebhookDedupeStore = {
  async seenOrRecord(scopedDedupeKey, topic, shopId) {
    try {
      await prisma.webhookEvent.create({
        data: {
          scopedDedupeKey,
          shopId,
          topic,
          webhookId: eventKeyFromScoped(scopedDedupeKey, shopId),
          rawBody: "",
        },
      });
      return false;
    } catch (err) {
      if (isUniqueViolation(err)) return true;
      throw err;
    }
  },
};

/** Back-compat alias; production uses Postgres (`postgresDedupe`). */
export const memoryDedupe: WebhookDedupeStore = postgresDedupe;

function isUniqueViolation(err: unknown): boolean {
  return typeof err === "object" && err !== null && "code" in err && (err as { code?: string }).code === PRISMA_UNIQUE_VIOLATION;
}

/** Persist raw event for async processing. Must not throw on duplicate. */
export const memorySink: WebhookSink = {
  async persist(event) {
    try {
      await prisma.webhookEvent.create({
        data: {
          scopedDedupeKey: `${event.shopId}:${event.webhookId}`,
          shopId: event.shopId,
          topic: event.topic,
          webhookId: event.webhookId,
          rawBody: event.rawBody,
          receivedAt: new Date(event.receivedAt),
        },
      });
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      // duplicate raw event already recorded — must not throw
    }
  },
};

let queuePromise: Promise<JobQueue> | null = null;
export function getSyncQueue(): Promise<JobQueue> {
  if (!queuePromise) queuePromise = createJobQueue({ backend: process.env.REDIS_URL ? "redis" : "memory" });
  return queuePromise;
}

/** Queue used by existing Phase-1 webhook routes (privacy etc.). */
export const memoryQueue: WebhookJobQueue = {
  async enqueue(job) {
    const q = await getSyncQueue();
    await q.enqueue({ shopId: job.shopId, body: { ...job }, serializationKey: `${job.shopId}:${job.topic}:${job.webhookId}` });
  },
};

/** W7 + R4 + A2.2: verified webhook → dedupe → same enqueueSyncJob path as manual (SyncJob + queue). */
export async function enqueueSyncWebhook(input: {
  shopId: string;
  topic: string;
  payload: Record<string, unknown>;
  webhookId: string;
  triggeredAt?: string;
}): Promise<string | null> {
  const scopedDedupeKey = `${input.shopId}:${input.webhookId}`;

  // R4: atomic dedupe before enqueue; duplicate → no-op.
  const already = await postgresDedupe.seenOrRecord(scopedDedupeKey, input.topic, input.shopId);
  if (already) return null;

  const { webhookToJobBody } = await import("@shopify-odoo/sync");
  const shaped = webhookToJobBody(input.shopId, input.topic, input.payload, input.webhookId, input.triggeredAt);
  if (!shaped) return null;

  const { enqueueSyncJob } = await import("./persistence.server.js");
  const result = await enqueueSyncJob({
    shopId: input.shopId,
    entityType: shaped.body.entityType,
    entityId: shaped.body.entityId,
    direction: "shopify_to_odoo",
    source: "webhook",
    payload: shaped.body.payload,
    topic: input.topic,
    webhookId: input.webhookId,
    idempotencyKey: `webhook:${input.shopId}:${shaped.body.entityType}:${shaped.body.entityId}:${input.webhookId}`,
  });
  return result.queueJobId;
}

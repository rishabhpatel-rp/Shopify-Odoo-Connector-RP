import type { JobQueue, QueueJobBody } from "@shopify-odoo/queue";
import type { SyncEntityType } from "./handlers/types.js";
import type { HandlerContext, HandlerResult, EntitySyncHandler } from "./handlers/types.js";
import { webhookToJobBody, type WebhookJobBody } from "./webhook-to-job.js";
import { adaptWebhookPayload } from "./webhook-to-payload.js";

/** Provides a fully-wired HandlerContext for a shop (decrypted Odoo + Shopify ports + settings + log). */
export type HandlerContextFactory = (shopId: string, entityType: SyncEntityType) => Promise<HandlerContext>;

export interface DispatchDeps {
  registry: { run(entityType: SyncEntityType, ctx: HandlerContext, payload: unknown): Promise<HandlerResult> };
  contextFactory: HandlerContextFactory;
}

export interface DispatchOutcome {
  ok: boolean;
  result?: HandlerResult;
  error?: string;
  /** webhook id for dedupe/logging */
  webhookId?: string;
}

/** W0: webhook-job → decrypted context → entity handler. Throws on handler error so worker nacks. */
export async function dispatchWebhookJob(
  body: WebhookJobBody,
  shopId: string,
  deps: DispatchDeps,
): Promise<DispatchOutcome> {
  const ctx = await deps.contextFactory(shopId, body.entityType);
  const result = await deps.registry.run(body.entityType, ctx, adaptWebhookPayload(body.entityType, body.payload));
  if (!result.ok) {
    // handler reported errors but didn't throw; treat as retryable failure for nack
    throw new Error(`handler ${body.entityType} failed: ${(result.errors ?? []).join("; ") || "unknown"}`);
  }
  return { ok: true, result, webhookId: body.webhookId };
}

/** W0: push a verified webhook onto the queue (per-record serialization). */
export async function enqueueWebhookJob(
  queue: JobQueue,
  input: { shopId: string; topic: string; payload: Record<string, unknown>; webhookId: string; triggeredAt?: string },
): Promise<string | null> {
  const job = webhookToJobBody(input.shopId, input.topic, input.payload, input.webhookId, input.triggeredAt);
  if (!job) return null;
  return queue.enqueue({ shopId: job.shopId, body: job.body as unknown as QueueJobBody, serializationKey: job.serializationKey });
}

export type { EntitySyncHandler };

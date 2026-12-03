import type { JobQueue, QueueJobBody } from "@shopify-odoo/queue";
import type { SyncEntityType } from "./handlers/types.js";
import type { HandlerContext, HandlerResult, EntitySyncHandler } from "./handlers/types.js";
import { webhookToJobBody, type WebhookJobBody } from "./webhook-to-job.js";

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
  // Wave A1: delegate to unified dispatchSyncJobBody (one code path).
  const { dispatchSyncJobBody } = await import("./dispatch-sync-job.js");
  const out = await dispatchSyncJobBody(
    {
      source: "webhook",
      entityType: body.entityType,
      entityId: body.entityId,
      direction: "shopify_to_odoo",
      payload: body.payload,
      ...(body.topic ? { topic: body.topic } : {}),
      webhookId: body.webhookId,
      ...(body.triggeredAt ? { triggeredAt: body.triggeredAt } : {}),
    },
    shopId,
    deps,
  );
  return { ok: true, result: out.result!, webhookId: body.webhookId };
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

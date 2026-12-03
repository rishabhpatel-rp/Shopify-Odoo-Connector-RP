import { webhookToJobBody } from "./webhook-to-job.js";
/** W0: webhook-job → decrypted context → entity handler. Throws on handler error so worker nacks. */
export async function dispatchWebhookJob(body, shopId, deps) {
    // Wave A1: delegate to unified dispatchSyncJobBody (one code path).
    const { dispatchSyncJobBody } = await import("./dispatch-sync-job.js");
    const out = await dispatchSyncJobBody({
        source: "webhook",
        entityType: body.entityType,
        entityId: body.entityId,
        direction: "shopify_to_odoo",
        payload: body.payload,
        ...(body.topic ? { topic: body.topic } : {}),
        webhookId: body.webhookId,
        ...(body.triggeredAt ? { triggeredAt: body.triggeredAt } : {}),
    }, shopId, deps);
    return { ok: true, result: out.result, webhookId: body.webhookId };
}
/** W0: push a verified webhook onto the queue (per-record serialization). */
export async function enqueueWebhookJob(queue, input) {
    const job = webhookToJobBody(input.shopId, input.topic, input.payload, input.webhookId, input.triggeredAt);
    if (!job)
        return null;
    return queue.enqueue({ shopId: job.shopId, body: job.body, serializationKey: job.serializationKey });
}
//# sourceMappingURL=job-dispatch.js.map
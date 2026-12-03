import { adaptWebhookPayload } from "./webhook-to-payload.js";
const KNOWN_ENTITIES = new Set([
    "product", "inventory", "customer", "order", "fulfillment", "refund", "payout",
    "metafield", "metaobject", "b2b_company", "lot", "crm_lead",
]);
function resolveEntityType(t) {
    if (!KNOWN_ENTITIES.has(t))
        throw new Error(`E_JOB_UNKNOWN_ENTITY: ${t}`);
    return t;
}
/**
 * Wave A1 (plan §2): unified dispatch for ALL sources (webhook | manual | schedule | reconciliation).
 * - webhook + topic → adaptWebhookPayload (extend per entity).
 * - other sources → body.payload as already-shaped handler payload.
 * - audit entityType → caller handles AuditRunner; passed through as payload.
 * Throws on hard failure so the worker can nack.
 */
export async function dispatchSyncJobBody(body, shopId, deps) {
    const entityType = resolveEntityType(body.entityType);
    // C3.2: only pass dryRun when requested; otherwise keep 2-arg call shape.
    const ctx = body.dryRun === true
        ? await deps.contextFactory(shopId, entityType, { dryRun: true })
        : await deps.contextFactory(shopId, entityType);
    let payload;
    if (body.source === "webhook" && body.topic) {
        payload = adaptWebhookPayload(entityType, body.payload, body.topic);
    }
    else {
        payload = body.payload;
    }
    const result = await deps.registry.run(entityType, ctx, payload);
    if (!result.ok) {
        throw new Error(`handler ${entityType} failed: ${(result.errors ?? []).join("; ") || "unknown"}`);
    }
    return { ok: true, result };
}
//# sourceMappingURL=dispatch-sync-job.js.map
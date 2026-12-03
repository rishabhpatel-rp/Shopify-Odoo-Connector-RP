import { createHash } from "node:crypto";
import { verifyShopifyWebhookHmac } from "./webhook-hmac.js";
export const PRIVACY_TOPICS = ["customers/data_request", "customers/redact", "shop/redact"];
export const UNINSTALL_TOPIC = "app/uninstalled";
export const SCOPES_UPDATE_TOPIC = "app/scopes_update";
/**
 * Framework-agnostic webhook intake:
 * verify HMAC on raw body → derive shop → dedupe by webhook id → persist → enqueue → accept.
 * HTTP layer returns 200 fast for accepted/duplicate, 401 for bad HMAC.
 */
export async function receiveShopifyWebhook(input) {
    const hmac = input.headers["x-shopify-hmac-sha256"];
    if (!verifyShopifyWebhookHmac(input.rawBody, hmac, input.secret)) {
        return { ok: false, status: 401, reason: "invalid HMAC" };
    }
    const shopId = (input.headers["x-shopify-shop-domain"] ?? "").trim();
    const topic = (input.headers["x-shopify-topic"] ?? "").trim();
    const webhookId = (input.headers["x-shopify-webhook-id"] ?? "").trim();
    if (!shopId || !topic)
        return { ok: false, status: 400, reason: "missing shop domain or topic" };
    // Shopify always sends X-Shopify-Webhook-Id; fall back to a body hash key if absent.
    const eventKey = webhookId || `${topic}:${bodyHash(input.rawBody)}`;
    // Scope dedupe by shopId so a webhook id can never collide across tenants.
    const scopedDedupeKey = `${shopId}:${eventKey}`;
    const already = await input.dedupe.seenOrRecord(scopedDedupeKey, topic, shopId);
    if (already)
        return { ok: true, duplicate: true };
    const receivedAt = (input.now ?? (() => new Date().toISOString()))();
    const event = { shopId, topic, webhookId: eventKey, rawBody: input.rawBody, receivedAt };
    if (input.sink)
        await input.sink.persist(event);
    if (input.queue)
        await input.queue.enqueue({ shopId, topic, webhookId: eventKey });
    return { ok: true, duplicate: false };
}
function bodyHash(body) {
    return createHash("sha256").update(body, "utf8").digest("hex");
}
//# sourceMappingURL=webhook-receiver.js.map
import { createHmac, timingSafeEqual } from "node:crypto";
/**
 * Phase 9 §6.4 — companion Odoo module **signed push** verification.
 *
 * Wire contract (emitted by `odoo_module/shopify_connector_bridge`):
 *   POST /webhooks/bridge
 *   X-Shopify-Bridge-Shop: <shopId>
 *   X-Shopify-Bridge-Timestamp: <unix seconds>
 *   X-Shopify-Bridge-Nonce: <random>
 *   X-Shopify-Bridge-Signature: v1=<hex HMAC-SHA256>
 *   signature = HMAC_SHA256(secret, `${timestamp}.${nonce}.${rawBody}`)
 *
 * Guarantees: constant-time compare; stale timestamp rejected; replayed nonce rejected;
 * unknown shop/model rejected; never logs secrets. `apply` still re-reads Odoo source-of-truth.
 */
export const BRIDGE_SIGNATURE_PREFIX = "v1=";
export const DEFAULT_BRIDGE_REPLAY_TOLERANCE_MS = 5 * 60_000;
export class MemoryBridgeReplayStore {
    keys = new Map();
    async seen(nonceKey) {
        const exp = this.keys.get(nonceKey);
        if (exp === undefined)
            return false;
        if (exp < Date.now()) {
            this.keys.delete(nonceKey);
            return false;
        }
        return true;
    }
    async remember(nonceKey, ttlMs) {
        this.keys.set(nonceKey, Date.now() + ttlMs);
    }
}
/** canonical signed string */
export function bridgeSigningString(timestamp, nonce, rawBody) {
    return `${timestamp}.${nonce}.${rawBody}`;
}
/** compute signature (used by tests + reference; Odoo module computes the same) */
export function signBridgePayload(secret, timestamp, nonce, rawBody) {
    return createHmac("sha256", secret).update(bridgeSigningString(timestamp, nonce, rawBody), "utf8").digest("hex");
}
export function verifyBridgeSignature(secret, timestamp, nonce, rawBody, signatureHeader) {
    if (!secret || !signatureHeader)
        return false;
    let provided = signatureHeader.trim();
    if (provided.startsWith(BRIDGE_SIGNATURE_PREFIX))
        provided = provided.slice(BRIDGE_SIGNATURE_PREFIX.length);
    const expected = signBridgePayload(secret, timestamp, nonce, rawBody);
    // constant-time; compare hex bytes
    let a;
    let b;
    try {
        a = Buffer.from(provided, "hex");
        b = Buffer.from(expected, "hex");
    }
    catch {
        return false;
    }
    if (a.length === 0 || a.length !== b.length)
        return false;
    try {
        return timingSafeEqual(a, b);
    }
    catch {
        return false;
    }
}
function parseTimestampMs(ts) {
    const trimmed = ts.trim();
    if (trimmed === "")
        return null;
    // unix seconds or ms or ISO-8601
    if (/^\d+$/.test(trimmed)) {
        const n = Number(trimmed);
        return trimmed.length <= 10 ? n * 1000 : n;
    }
    const t = Date.parse(trimmed);
    return Number.isNaN(t) ? null : t;
}
/** Known Odoo models we act on; unknown models are accepted-but-ignored by caller. */
export const BRIDGE_MODELS = [
    "product.template",
    "product.product",
    "res.partner",
    "sale.order",
    "account.move",
    "stock.picking",
];
const BRIDGE_ACTIONS = new Set(["create", "write", "unlink"]);
/** map Odoo model → connector SyncEntityType (null = ignore). */
export function bridgeModelToEntityType(model) {
    switch (model) {
        case "product.template":
        case "product.product":
            return "product";
        case "res.partner":
            return "customer";
        case "sale.order":
            return "order";
        case "account.move":
            return "order";
        case "stock.picking":
            return "fulfillment";
        default:
            return null;
    }
}
export function bridgeActionToOperation(action) {
    switch (action) {
        case "create": return "create";
        case "write": return "update";
        case "unlink": return "delete";
    }
}
/** Full verify + parse. Order: shape → shop → timestamp → signature → replay. */
export async function verifyBridgePush(input) {
    const shopId = (input.shopId ?? "").trim();
    const timestamp = (input.timestamp ?? "").trim();
    const nonce = (input.nonce ?? "").trim();
    const signature = (input.signature ?? "").trim();
    const tolerance = input.toleranceMs ?? DEFAULT_BRIDGE_REPLAY_TOLERANCE_MS;
    const now = input.now ?? Date.now();
    if (!shopId)
        return { ok: false, failure: "missing_shop" };
    if (!signature)
        return { ok: false, failure: "missing_signature" };
    if (!timestamp)
        return { ok: false, failure: "missing_timestamp" };
    if (!nonce)
        return { ok: false, failure: "missing_nonce" };
    const tsMs = parseTimestampMs(timestamp);
    if (tsMs === null)
        return { ok: false, failure: "malformed" };
    if (Math.abs(now - tsMs) > tolerance)
        return { ok: false, failure: "stale_timestamp" };
    let secret;
    try {
        secret = await input.resolveSecret(shopId);
    }
    catch {
        secret = null;
    }
    if (!secret)
        return { ok: false, failure: "unknown_shop" };
    if (!verifyBridgeSignature(secret, timestamp, nonce, input.rawBody, signature)) {
        return { ok: false, failure: "bad_signature" };
    }
    // replay protection (after signature validation)
    const nonceKey = `${shopId}:${nonce}`;
    if (input.replayStore) {
        if (await input.replayStore.seen(nonceKey))
            return { ok: false, failure: "replayed_nonce" };
        await input.replayStore.remember(nonceKey, tolerance);
    }
    // parse body
    let body;
    try {
        body = JSON.parse(input.rawBody);
    }
    catch {
        return { ok: false, failure: "malformed" };
    }
    const model = typeof body.model === "string" ? body.model : "";
    const action = body.action;
    const odooId = body.odooId;
    if (!model || !BRIDGE_ACTIONS.has(action) || (odooId === undefined || odooId === null || odooId === "")) {
        return { ok: false, failure: "malformed" };
    }
    if (body.shopId && body.shopId.trim() !== shopId)
        return { ok: false, failure: "unknown_shop" };
    const event = {
        shopId,
        model,
        odooId,
        action,
        xShopifyId: body.xShopifyId ?? null,
        companyId: body.companyId ?? null,
        changedFields: Array.isArray(body.changedFields) ? body.changedFields.map(String) : [],
        ...(body.occurredAt !== undefined ? { occurredAt: body.occurredAt } : {}),
        payload: (body.payload ?? null),
    };
    return { ok: true, event };
}
//# sourceMappingURL=signed-push.js.map
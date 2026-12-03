import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
export const API_KEY_PREFIX = "soc_"; // shopify-odoo-connector; non-secret display prefix
/** SHA-256 hex of presented key. Plaintext never persisted. */
export function hashApiKey(key) {
    return createHash("sha256").update(key, "utf8").digest("hex");
}
/** Generate a fresh key. Return `key` to user ONCE; persist only `keyHash` + `keyPrefix`. */
export function generateApiKey(opts = {}) {
    const prefix = opts.prefix ?? API_KEY_PREFIX;
    const secret = randomBytes(32).toString("base64url");
    const key = `${prefix}${secret}`;
    return { key, keyHash: hashApiKey(key), keyPrefix: key.slice(0, prefix.length + 4) };
}
export function constantTimeEqualHex(a, b) {
    let ba;
    let bb;
    try {
        ba = Buffer.from(a, "hex");
        bb = Buffer.from(b, "hex");
    }
    catch {
        return false;
    }
    if (ba.length === 0 || ba.length !== bb.length)
        return false;
    try {
        return timingSafeEqual(ba, bb);
    }
    catch {
        return false;
    }
}
export function parseScopes(scopes) {
    return scopes.split(",").map((s) => s.trim()).filter(Boolean);
}
export function hasScope(key, scope) {
    const s = parseScopes(key.scopes);
    return s.includes("*") || s.includes(scope);
}
/** Verify `Authorization: Bearer <key>`. */
export async function verifyApiKey(authorizationHeader, store, opts = {}) {
    const header = (authorizationHeader ?? "").trim();
    if (!header)
        return { ok: false, failure: "missing" };
    const m = /^Bearer\s+(\S+)$/i.exec(header);
    if (!m)
        return { ok: false, failure: "malformed" };
    const presented = m[1];
    const keyHash = hashApiKey(presented);
    const rec = await store.findByHash(keyHash);
    // constant-time compare against stored hash (defense in depth)
    if (!rec || !constantTimeEqualHex(rec.keyHash, keyHash))
        return { ok: false, failure: "unknown" };
    if (!rec.enabled)
        return { ok: false, failure: "disabled" };
    if (opts.requiredScope && !hasScope(rec, opts.requiredScope))
        return { ok: false, failure: "insufficient_scope" };
    if (opts.rateLimiter && !opts.rateLimiter.tryConsume(`${rec.shopId}:${rec.id}`))
        return { ok: false, failure: "rate_limited" };
    await store.touchLastUsed(rec.id, opts.nowIso ?? new Date().toISOString());
    return { ok: true, key: rec };
}
/** Simple in-memory token-bucket rate limiter (per key). */
export class RateLimiter {
    capacity;
    refillPerMs;
    now;
    buckets = new Map();
    constructor(capacity = 100, refillPerMs = 100 / 60_000, now = () => Date.now()) {
        this.capacity = capacity;
        this.refillPerMs = refillPerMs;
        this.now = now;
    }
    tryConsume(id, cost = 1) {
        const t = this.now();
        const b = this.buckets.get(id) ?? { tokens: this.capacity, lastMs: t };
        const refilled = Math.min(this.capacity, b.tokens + (t - b.lastMs) * this.refillPerMs);
        if (refilled < cost) {
            this.buckets.set(id, { tokens: refilled, lastMs: t });
            return false;
        }
        this.buckets.set(id, { tokens: refilled - cost, lastMs: t });
        return true;
    }
}
//# sourceMappingURL=api-keys.js.map
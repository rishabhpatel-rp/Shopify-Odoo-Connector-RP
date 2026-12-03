import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Phase 10 X9 — public API keys (NO billing). Plaintext key shown once; only SHA-256 hash stored.
 * Multi-tenant: key is scoped to one shop; scopes; constant-time compare; rate limiting hook.
 */

export interface ApiKeyRecord {
  id: string;
  shopId: string;
  name: string;
  keyHash: string;
  keyPrefix: string;
  scopes: string; // comma-separated
  enabled: boolean;
  lastUsedAt?: string | null;
}

export interface ApiKeyStore {
  findByHash(keyHash: string): Promise<ApiKeyRecord | null>;
  touchLastUsed(id: string, atIso: string): Promise<void>;
}

export const API_KEY_PREFIX = "soc_"; // shopify-odoo-connector; non-secret display prefix

/** SHA-256 hex of presented key. Plaintext never persisted. */
export function hashApiKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Generate a fresh key. Return `key` to user ONCE; persist only `keyHash` + `keyPrefix`. */
export function generateApiKey(opts: { prefix?: string } = {}): { key: string; keyHash: string; keyPrefix: string } {
  const prefix = opts.prefix ?? API_KEY_PREFIX;
  const secret = randomBytes(32).toString("base64url");
  const key = `${prefix}${secret}`;
  return { key, keyHash: hashApiKey(key), keyPrefix: key.slice(0, prefix.length + 4) };
}

export function constantTimeEqualHex(a: string, b: string): boolean {
  let ba: Buffer; let bb: Buffer;
  try { ba = Buffer.from(a, "hex"); bb = Buffer.from(b, "hex"); } catch { return false; }
  if (ba.length === 0 || ba.length !== bb.length) return false;
  try { return timingSafeEqual(ba, bb); } catch { return false; }
}

export function parseScopes(scopes: string): string[] {
  return scopes.split(",").map((s) => s.trim()).filter(Boolean);
}

export function hasScope(key: ApiKeyRecord, scope: string): boolean {
  const s = parseScopes(key.scopes);
  return s.includes("*") || s.includes(scope);
}

export type ApiKeyAuthFailure = "missing" | "malformed" | "unknown" | "disabled" | "insufficient_scope" | "rate_limited";

export interface ApiKeyAuthResult {
  ok: boolean;
  failure?: ApiKeyAuthFailure;
  key?: ApiKeyRecord;
}

/** Verify `Authorization: Bearer <key>`. */
export async function verifyApiKey(
  authorizationHeader: string | null | undefined,
  store: ApiKeyStore,
  opts: { requiredScope?: string; rateLimiter?: RateLimiter; nowIso?: string } = {},
): Promise<ApiKeyAuthResult> {
  const header = (authorizationHeader ?? "").trim();
  if (!header) return { ok: false, failure: "missing" };
  const m = /^Bearer\s+(\S+)$/i.exec(header);
  if (!m) return { ok: false, failure: "malformed" };
  const presented = m[1]!;
  const keyHash = hashApiKey(presented);
  const rec = await store.findByHash(keyHash);
  // constant-time compare against stored hash (defense in depth)
  if (!rec || !constantTimeEqualHex(rec.keyHash, keyHash)) return { ok: false, failure: "unknown" };
  if (!rec.enabled) return { ok: false, failure: "disabled" };
  if (opts.requiredScope && !hasScope(rec, opts.requiredScope)) return { ok: false, failure: "insufficient_scope" };
  if (opts.rateLimiter && !opts.rateLimiter.tryConsume(`${rec.shopId}:${rec.id}`)) return { ok: false, failure: "rate_limited" };
  await store.touchLastUsed(rec.id, opts.nowIso ?? new Date().toISOString());
  return { ok: true, key: rec };
}

/** Simple in-memory token-bucket rate limiter (per key). */
export class RateLimiter {
  private buckets = new Map<string, { tokens: number; lastMs: number }>();
  constructor(private readonly capacity = 100, private readonly refillPerMs = 100 / 60_000, private readonly now: () => number = () => Date.now()) {}
  tryConsume(id: string, cost = 1): boolean {
    const t = this.now();
    const b = this.buckets.get(id) ?? { tokens: this.capacity, lastMs: t };
    const refilled = Math.min(this.capacity, b.tokens + (t - b.lastMs) * this.refillPerMs);
    if (refilled < cost) { this.buckets.set(id, { tokens: refilled, lastMs: t }); return false; }
    this.buckets.set(id, { tokens: refilled - cost, lastMs: t });
    return true;
  }
}

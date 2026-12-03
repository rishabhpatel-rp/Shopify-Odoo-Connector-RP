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
    scopes: string;
    enabled: boolean;
    lastUsedAt?: string | null;
}
export interface ApiKeyStore {
    findByHash(keyHash: string): Promise<ApiKeyRecord | null>;
    touchLastUsed(id: string, atIso: string): Promise<void>;
}
export declare const API_KEY_PREFIX = "soc_";
/** SHA-256 hex of presented key. Plaintext never persisted. */
export declare function hashApiKey(key: string): string;
/** Generate a fresh key. Return `key` to user ONCE; persist only `keyHash` + `keyPrefix`. */
export declare function generateApiKey(opts?: {
    prefix?: string;
}): {
    key: string;
    keyHash: string;
    keyPrefix: string;
};
export declare function constantTimeEqualHex(a: string, b: string): boolean;
export declare function parseScopes(scopes: string): string[];
export declare function hasScope(key: ApiKeyRecord, scope: string): boolean;
export type ApiKeyAuthFailure = "missing" | "malformed" | "unknown" | "disabled" | "insufficient_scope" | "rate_limited";
export interface ApiKeyAuthResult {
    ok: boolean;
    failure?: ApiKeyAuthFailure;
    key?: ApiKeyRecord;
}
/** Verify `Authorization: Bearer <key>`. */
export declare function verifyApiKey(authorizationHeader: string | null | undefined, store: ApiKeyStore, opts?: {
    requiredScope?: string;
    rateLimiter?: RateLimiter;
    nowIso?: string;
}): Promise<ApiKeyAuthResult>;
/** Simple in-memory token-bucket rate limiter (per key). */
export declare class RateLimiter {
    private readonly capacity;
    private readonly refillPerMs;
    private readonly now;
    private buckets;
    constructor(capacity?: number, refillPerMs?: number, now?: () => number);
    tryConsume(id: string, cost?: number): boolean;
}
//# sourceMappingURL=api-keys.d.ts.map
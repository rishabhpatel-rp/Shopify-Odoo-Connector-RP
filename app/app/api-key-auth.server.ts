import prisma from "./db.server";
import { verifyApiKey, RateLimiter, type ApiKeyRecord, type ApiKeyStore } from "@shopify-odoo/sync";

/** Prisma-backed public API key store. Tenant-scoped; only keyHash stored. */
export class PrismaApiKeyStore implements ApiKeyStore {
  async findByHash(keyHash: string): Promise<ApiKeyRecord | null> {
    const r = await prisma.apiKey.findUnique({ where: { keyHash } });
    if (!r) return null;
    return { id: r.id, shopId: r.shopId, name: r.name, keyHash: r.keyHash, keyPrefix: r.keyPrefix, scopes: r.scopes, enabled: r.enabled, lastUsedAt: r.lastUsedAt?.toISOString() ?? null };
  }
  async touchLastUsed(id: string, atIso: string): Promise<void> {
    await prisma.apiKey.update({ where: { id }, data: { lastUsedAt: new Date(atIso) } });
  }
}

export const apiRateLimiter = new RateLimiter(120, 120 / 60_000); // 120/min per key

export class ApiKeyError extends Error {
  constructor(readonly failure: string, readonly httpStatus: number) { super(`E_API_KEY_${failure.toUpperCase()}`); this.name = "ApiKeyError"; }
}

/** Public API auth (Phase 10 X9; NO billing). Bearer soc_...; scope; rate limit. */
export async function requireApiKey(request: Request, opts: { requiredScope?: string } = {}): Promise<ApiKeyRecord> {
  const result = await verifyApiKey(request.headers.get("authorization"), new PrismaApiKeyStore(), { requiredScope: opts.requiredScope, rateLimiter: apiRateLimiter });
  if (!result.ok || !result.key) throw new ApiKeyError(result.failure ?? "unknown", httpStatusFor(result.failure ?? "unknown"));
  return result.key;
}

function httpStatusFor(failure: string): number {
  switch (failure) {
    case "rate_limited": return 429;
    case "insufficient_scope": return 403;
    case "disabled": return 403;
    case "missing":
    case "malformed":
    case "unknown": return 401;
    default: return 401;
  }
}

/** Create an API key (admin action); returns plaintext ONCE. Persists only hash + prefix. */
export async function createApiKey(input: { shopId: string; name: string; scopes?: string }): Promise<{ id: string; key: string }> {
  const { generateApiKey } = await import("@shopify-odoo/sync");
  const g = generateApiKey();
  const rec = await prisma.apiKey.create({
    data: { shopId: input.shopId, name: input.name, keyHash: g.keyHash, keyPrefix: g.keyPrefix, scopes: input.scopes ?? "read", enabled: true },
  });
  return { id: rec.id, key: g.key }; // plaintext shown once; not stored
}

import { describe, expect, it } from "vitest";
import { generateApiKey, hashApiKey, verifyApiKey, hasScope, RateLimiter, } from "./api-keys.js";
class MemStore {
    recs;
    constructor(recs) {
        this.recs = recs;
    }
    async findByHash(keyHash) { return this.recs.find((r) => r.keyHash === keyHash) ?? null; }
    touched = [];
    async touchLastUsed(id) { this.touched.push(id); }
}
const shopId = "shop-a.myshopify.com";
function makeKey(over = {}) {
    const g = generateApiKey();
    return { key: g.key, rec: { id: "k1", shopId, name: "test", keyHash: g.keyHash, keyPrefix: g.keyPrefix, scopes: "read", enabled: true, ...over } };
}
describe("api key generation + hashing", () => {
    it("generateApiKey returns key once + stores only hash; prefix non-secret", () => {
        const g = generateApiKey();
        expect(g.key.startsWith("soc_")).toBe(true);
        expect(g.keyHash).toBe(hashApiKey(g.key));
        expect(g.keyHash).not.toContain(g.key);
        expect(g.key.startsWith(g.keyPrefix)).toBe(true);
        expect(g.keyPrefix.length).toBeLessThan(g.key.length);
    });
    it("hashApiKey is sha256 hex", () => {
        expect(hashApiKey("x")).toMatch(/^[0-9a-f]{64}$/);
    });
});
describe("verifyApiKey (public API auth; no billing)", () => {
    it("accepts a valid Bearer key; scoped to its shop; touches lastUsed", async () => {
        const { rec, key } = makeKey({ scopes: "read,write" });
        const store = new MemStore([rec]);
        const r = await verifyApiKey(`Bearer ${key}`, store, { requiredScope: "read" });
        expect(r.ok).toBe(true);
        expect(r.key?.shopId).toBe(shopId);
        expect(store.touched).toEqual(["k1"]);
    });
    it("rejects missing / malformed header", async () => {
        const store = new MemStore([]);
        expect((await verifyApiKey(null, store)).failure).toBe("missing");
        expect((await verifyApiKey("", store)).failure).toBe("missing");
        expect((await verifyApiKey("Basic x", store)).failure).toBe("malformed");
        expect((await verifyApiKey("Bearer", store)).failure).toBe("malformed");
    });
    it("rejects unknown key", async () => {
        const store = new MemStore([]);
        expect((await verifyApiKey("Bearer nope", store)).failure).toBe("unknown");
    });
    it("rejects disabled key", async () => {
        const { rec, key } = makeKey({ enabled: false });
        expect((await verifyApiKey(`Bearer ${key}`, new MemStore([rec]))).failure).toBe("disabled");
    });
    it("rejects insufficient scope", async () => {
        const { rec, key } = makeKey({ scopes: "read" });
        expect((await verifyApiKey(`Bearer ${key}`, new MemStore([rec]), { requiredScope: "write" })).failure).toBe("insufficient_scope");
    });
    it("rate limits", async () => {
        const { rec, key } = makeKey({ scopes: "*" });
        const store = new MemStore([rec]);
        const rl = new RateLimiter(1, 0); // capacity 1, no refill
        expect((await verifyApiKey(`Bearer ${key}`, store, { rateLimiter: rl })).ok).toBe(true);
        expect((await verifyApiKey(`Bearer ${key}`, store, { rateLimiter: rl })).failure).toBe("rate_limited");
    });
    it("multi-tenant: a key only ever resolves to its own shop", async () => {
        const { rec, key } = makeKey({ shopId });
        const r = await verifyApiKey(`Bearer ${key}`, new MemStore([rec]));
        expect(r.key?.shopId).toBe(shopId);
        expect(r.key?.shopId).not.toBe("other-shop");
    });
});
describe("scopes", () => {
    it("hasScope supports comma list + wildcard", () => {
        expect(hasScope({ scopes: "read,write" }, "read")).toBe(true);
        expect(hasScope({ scopes: "*" }, "anything")).toBe(true);
        expect(hasScope({ scopes: "read" }, "write")).toBe(false);
    });
});
describe("RateLimiter", () => {
    it("token bucket refills over time", () => {
        let t = 0;
        const rl = new RateLimiter(2, 1 / 1000, () => t);
        expect(rl.tryConsume("a")).toBe(true);
        expect(rl.tryConsume("a")).toBe(true);
        expect(rl.tryConsume("a")).toBe(false);
        t = 1000; // +1 token
        expect(rl.tryConsume("a")).toBe(true);
    });
});
//# sourceMappingURL=api-keys.test.js.map
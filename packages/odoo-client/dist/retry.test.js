import { describe, expect, it } from "vitest";
import { OdooError } from "./types.js";
import { backoffMs, classifyOdooError, isRetryable, withRetry } from "./retry.js";
describe("classifyOdooError", () => {
    it("transient", () => {
        expect(classifyOdooError(new OdooError("E_ODOO_TIMEOUT", "t"))).toBe("transient");
        expect(classifyOdooError(new OdooError("E_ODOO_UNREACHABLE", "u"))).toBe("transient");
        expect(classifyOdooError(new OdooError("E_ODOO_SERVER", "s"))).toBe("transient");
        expect(classifyOdooError(new OdooError("E_ODOO_HTTP", "h", { httpStatus: 503 }))).toBe("transient");
    });
    it("auth permanent", () => {
        expect(classifyOdooError(new OdooError("E_ODOO_AUTH", "no"))).toBe("auth");
        expect(isRetryable(new OdooError("E_ODOO_AUTH", "no"))).toBe(false);
    });
    it("permanent rpc", () => {
        expect(classifyOdooError(new OdooError("E_ODOO_RPC", "bad"))).toBe("permanent");
        expect(isRetryable(new OdooError("E_ODOO_RPC", "bad"))).toBe(false);
    });
    it("lock contention §22.11", () => {
        expect(classifyOdooError(new OdooError("E_ODOO_SERVER", "psycopg2.errors.LockNotAvailable: could not obtain lock"))).toBe("lock");
        expect(classifyOdooError(new OdooError("E_ODOO_RPC", "deadlock detected"))).toBe("lock");
        expect(classifyOdooError(new Error("serialization failure"))).toBe("lock");
        expect(isRetryable(new OdooError("E_ODOO_SERVER", "LockNotAvailable"))).toBe(true);
    });
});
describe("backoffMs", () => {
    it("lock uses short 1-3s jitter", () => {
        const d = backoffMs(1, "lock", { baseMs: 250, maxMs: 10000, random: () => 0 });
        expect(d).toBe(1000);
        const d2 = backoffMs(1, "lock", { baseMs: 250, maxMs: 10000, random: () => 0.999 });
        expect(d2).toBeGreaterThanOrEqual(1000);
        expect(d2).toBeLessThanOrEqual(3000);
    });
    it("transient exponential + jitter, capped", () => {
        expect(backoffMs(1, "transient", { baseMs: 250, maxMs: 10000, random: () => 0 })).toBe(250);
        expect(backoffMs(2, "transient", { baseMs: 250, maxMs: 10000, random: () => 0 })).toBe(500);
        expect(backoffMs(3, "transient", { baseMs: 250, maxMs: 10000, random: () => 0 })).toBe(1000);
        expect(backoffMs(20, "transient", { baseMs: 250, maxMs: 10000, random: () => 0 })).toBe(10000);
    });
});
describe("withRetry", () => {
    const noSleep = async () => { };
    it("retries transient then succeeds", async () => {
        let n = 0;
        const out = await withRetry(async () => { n++; if (n < 3)
            throw new OdooError("E_ODOO_SERVER", "x"); return "ok"; }, { sleep: noSleep, random: () => 0 });
        expect(out).toBe("ok");
        expect(n).toBe(3);
    });
    it("does not retry permanent/auth", async () => {
        let n = 0;
        await expect(withRetry(async () => { n++; throw new OdooError("E_ODOO_AUTH", "no"); }, { sleep: noSleep })).rejects.toThrow("no");
        expect(n).toBe(1);
    });
    it("dead-letters after maxAttempts", async () => {
        let n = 0;
        await expect(withRetry(async () => { n++; throw new OdooError("E_ODOO_SERVER", "x"); }, { sleep: noSleep, maxAttempts: 3, random: () => 0 })).rejects.toThrow();
        expect(n).toBe(3);
    });
    it("lock uses separate maxLockAttempts", async () => {
        let n = 0;
        await expect(withRetry(async () => { n++; throw new OdooError("E_ODOO_SERVER", "LockNotAvailable"); }, { sleep: noSleep, maxLockAttempts: 2, maxAttempts: 5, random: () => 0 })).rejects.toThrow();
        expect(n).toBe(2);
    });
});
//# sourceMappingURL=retry.test.js.map
import { describe, expect, it } from "vitest";
import { EnvelopeCipher, generateMasterKey, keyFromMaterial, redactSecrets, verifyHmacSha256, hmacSha256 } from "./index.js";
describe("EnvelopeCipher", () => {
    const { key } = generateMasterKey("k1");
    const cipher = new EnvelopeCipher(key);
    it("round-trips secrets", () => {
        const token = cipher.encrypt("odoo-api-key-secret");
        expect(token).not.toContain("odoo-api-key-secret");
        expect(cipher.decrypt(token)).toBe("odoo-api-key-secret");
    });
    it("uses random IV (non-deterministic)", () => {
        expect(cipher.encrypt("x")).not.toBe(cipher.encrypt("x"));
    });
    it("rejects tampering (authenticated encryption)", () => {
        const token = cipher.encrypt("secret");
        const raw = JSON.parse(Buffer.from(token, "base64").toString("utf8"));
        raw.ct = Buffer.from("AAAA").toString("base64");
        const tampered = Buffer.from(JSON.stringify(raw)).toString("base64");
        expect(() => cipher.decrypt(tampered)).toThrow(/E_CRYPTO_AUTH_FAILED/);
    });
    it("supports key rotation + rewrap", () => {
        const oldK = keyFromMaterial(generateMasterKey().material, "k0");
        const newK = keyFromMaterial(generateMasterKey().material, "k1");
        const old = new EnvelopeCipher(oldK);
        const rotated = new EnvelopeCipher([oldK, newK], "k1");
        const token = old.encrypt("rotate-me");
        expect(rotated.decrypt(token)).toBe("rotate-me");
        const rewrapped = rotated.rewrap(token);
        expect(new EnvelopeCipher(newK).decrypt(rewrapped)).toBe("rotate-me");
    });
    it("rejects malformed + unknown key", () => {
        expect(() => cipher.decrypt("not-base64-json")).toThrow();
        const k = generateMasterKey("other");
        expect(() => new EnvelopeCipher(key).decrypt(new EnvelopeCipher(k.key).encrypt("x"))).toThrow(/E_CRYPTO_UNKNOWN_KEY/);
    });
});
describe("keyFromMaterial", () => {
    it("accepts base64 32-byte or derives", () => {
        expect(keyFromMaterial(generateMasterKey().material).key.length).toBe(32);
        expect(keyFromMaterial("some random phrase").key.length).toBe(32);
    });
});
describe("redactSecrets", () => {
    it("masks secret-named fields recursively", () => {
        const out = redactSecrets({ accessTokenEnc: "x", apiKey: "y", name: "keep", nested: { clientSecret: "z", ok: 1 } });
        expect(out["accessTokenEnc"]).toBe("[REDACTED]");
        expect(out["apiKey"]).toBe("[REDACTED]");
        expect(out["name"]).toBe("keep");
        expect(out["nested"]["clientSecret"]).toBe("[REDACTED]");
        expect(out["nested"]["ok"]).toBe(1);
    });
});
describe("webhook HMAC (raw body, constant-time)", () => {
    it("verifies valid and rejects invalid", () => {
        const secret = "app-secret";
        const body = '{"id":1,"name":"x"}';
        const good = hmacSha256(secret, body);
        expect(verifyHmacSha256(secret, body, good)).toBe(true);
        expect(verifyHmacSha256(secret, body, Buffer.from("nope").toString("base64"))).toBe(false);
        expect(verifyHmacSha256(secret, body + " ", good)).toBe(false);
        expect(verifyHmacSha256("wrong", body, good)).toBe(false);
        expect(verifyHmacSha256(secret, body, "!!!not-base64!!!")).toBe(false);
    });
});
//# sourceMappingURL=index.test.js.map
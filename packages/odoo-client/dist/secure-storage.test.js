import { beforeAll, describe, expect, it } from "vitest";
import { encryptOdooCredentials, decryptOdooCredentials, rotateOdooApiKeyEnvelope } from "./secure-storage.js";
const ENV = { ENCRYPTION_MASTER_KEY: "test-master-key-material", ENCRYPTION_KEY_ID: "k1" };
describe("secure Odoo connection storage", () => {
    beforeAll(() => { process.env["ENCRYPTION_MASTER_KEY"] = "test-master-key-material"; process.env["ENCRYPTION_KEY_ID"] = "k1"; });
    it("encrypts apiKey; plaintext not present; round-trips", () => {
        const stored = encryptOdooCredentials({ shopId: "s", url: "https://odoo.example", db: "d", username: "u", apiKey: "SECRET-KEY" }, ENV);
        expect(stored.apiKeyEnc).not.toContain("SECRET-KEY");
        expect(JSON.stringify(stored)).not.toContain("SECRET-KEY");
        expect(stored.url).toBe("https://odoo.example");
        const back = decryptOdooCredentials(stored, ENV);
        expect(back.apiKey).toBe("SECRET-KEY");
        expect(back.shopId).toBe("s");
    });
    it("rotation re-wraps; still decrypts", () => {
        const stored = encryptOdooCredentials({ shopId: "s", url: "u", db: "d", username: "u", apiKey: "k" }, ENV);
        const rotated = rotateOdooApiKeyEnvelope(stored.apiKeyEnc, ENV);
        expect(decryptOdooCredentials({ ...stored, apiKeyEnc: rotated }, ENV).apiKey).toBe("k");
    });
    it("fails without master key", () => {
        expect(() => encryptOdooCredentials({ shopId: "s", url: "u", db: "d", username: "u", apiKey: "k" }, {})).toThrow();
    });
});
//# sourceMappingURL=secure-storage.test.js.map
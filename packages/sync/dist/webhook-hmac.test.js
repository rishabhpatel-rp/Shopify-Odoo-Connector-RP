import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyShopifyWebhookHmac } from "./webhook-hmac.js";
const SECRET = "test-app-secret";
const BODY = JSON.stringify({ id: 1, name: "x" });
function sign(body, secret = SECRET) {
    return createHmac("sha256", secret).update(Buffer.from(body, "utf8")).digest("base64");
}
describe("verifyShopifyWebhookHmac", () => {
    it("accepts a correct base64 HMAC-SHA256 over raw body", () => {
        expect(verifyShopifyWebhookHmac(BODY, sign(BODY), SECRET)).toBe(true);
    });
    it("accepts Buffer raw body identical to string body", () => {
        expect(verifyShopifyWebhookHmac(Buffer.from(BODY, "utf8"), sign(BODY), SECRET)).toBe(true);
    });
    it("rejects tampered body", () => {
        expect(verifyShopifyWebhookHmac(BODY + " ", sign(BODY), SECRET)).toBe(false);
    });
    it("rejects wrong secret", () => {
        expect(verifyShopifyWebhookHmac(BODY, sign(BODY, "other"), SECRET)).toBe(false);
    });
    it("rejects missing/invalid header", () => {
        expect(verifyShopifyWebhookHmac(BODY, undefined, SECRET)).toBe(false);
        expect(verifyShopifyWebhookHmac(BODY, "", SECRET)).toBe(false);
        expect(verifyShopifyWebhookHmac(BODY, "!!!not-base64!!!", SECRET)).toBe(false);
    });
    it("rejects when secret empty", () => {
        expect(verifyShopifyWebhookHmac(BODY, sign(BODY), "")).toBe(false);
    });
});
//# sourceMappingURL=webhook-hmac.test.js.map
import { createHmac, timingSafeEqual } from "node:crypto";
/**
 * Verify Shopify webhook HMAC-SHA256 (base64) over the raw request body.
 * Constant-time comparison. Returns false on any malformed input. Never logs secrets.
 */
export function verifyShopifyWebhookHmac(rawBody, hmacHeader, secret) {
    if (!hmacHeader || !secret)
        return false;
    let provided;
    try {
        provided = Buffer.from(hmacHeader.trim(), "base64");
    }
    catch {
        return false;
    }
    const body = typeof rawBody === "string" ? Buffer.from(rawBody, "utf8") : rawBody;
    const expected = createHmac("sha256", secret).update(body).digest();
    if (provided.length !== expected.length)
        return false;
    try {
        return timingSafeEqual(provided, expected);
    }
    catch {
        return false;
    }
}
//# sourceMappingURL=webhook-hmac.js.map
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { receiveShopifyWebhook } from "./webhook-receiver.js";
import { webhookAcceptanceToResponse } from "./webhook-http.js";
const SECRET = "test-secret";
function sign(body) {
    return createHmac("sha256", SECRET).update(body, "utf8").digest("base64");
}
describe("webhook HTTP mapping (§22.13 / Phase-1 AC)", () => {
    it("invalid HMAC → 401 Response, no success body", async () => {
        const body = JSON.stringify({ id: 1 });
        const result = await receiveShopifyWebhook({
            rawBody: body,
            headers: {
                "x-shopify-hmac-sha256": "not-valid",
                "x-shopify-shop-domain": "a.myshopify.com",
                "x-shopify-topic": "app/uninstalled",
                "x-shopify-webhook-id": "w1",
            },
            secret: SECRET,
            dedupe: { seenOrRecord: async () => false },
            queue: { enqueue: async () => { } },
        });
        const res = webhookAcceptanceToResponse(result);
        expect(res.status).toBe(401);
    });
    it("valid HMAC → 200", async () => {
        const body = "{}";
        const result = await receiveShopifyWebhook({
            rawBody: body,
            headers: {
                "x-shopify-hmac-sha256": sign(body),
                "x-shopify-shop-domain": "a.myshopify.com",
                "x-shopify-topic": "app/uninstalled",
                "x-shopify-webhook-id": "w2",
            },
            secret: SECRET,
            dedupe: { seenOrRecord: async () => false },
            queue: { enqueue: async () => { } },
        });
        const res = webhookAcceptanceToResponse(result);
        expect(res.status).toBe(200);
    });
});
//# sourceMappingURL=webhook-http.test.js.map
import { describe, expect, it } from "vitest";
import { handlePrivacyWebhook, noopPrivacyHooks } from "./privacy.js";
const SHOP = "demo.myshopify.com";
function spyHooks() {
    const calls = [];
    return {
        calls,
        onCustomerDataRequest: async (_c, id) => { calls.push(`data_request:${id ?? "null"}`); },
        onCustomerRedact: async (_c, id) => { calls.push(`redact_customer:${id ?? "null"}`); },
        onShopRedact: async () => { calls.push("redact_shop"); },
        onAppUninstalled: async () => { calls.push("uninstalled"); },
    };
}
describe("handlePrivacyWebhook", () => {
    it("customers/data_request records request with customer id", async () => {
        const h = spyHooks();
        const r = await handlePrivacyWebhook({ shopId: SHOP, topic: "customers/data_request", rawBody: JSON.stringify({ customer: { id: 42 } }), receivedAt: "t" }, h);
        expect(r.accepted).toBe(true);
        expect(h.calls).toEqual(["data_request:42"]);
    });
    it("customers/redact redacts customer", async () => {
        const h = spyHooks();
        await handlePrivacyWebhook({ shopId: SHOP, topic: "customers/redact", rawBody: JSON.stringify({ customer_id: 7 }), receivedAt: "t" }, h);
        expect(h.calls).toEqual(["redact_customer:7"]);
    });
    it("shop/redact redacts shop", async () => {
        const h = spyHooks();
        await handlePrivacyWebhook({ shopId: SHOP, topic: "shop/redact", rawBody: "{}", receivedAt: "t" }, h);
        expect(h.calls).toEqual(["redact_shop"]);
    });
    it("app/uninstalled triggers cleanup", async () => {
        const h = spyHooks();
        await handlePrivacyWebhook({ shopId: SHOP, topic: "app/uninstalled", rawBody: "{}", receivedAt: "t" }, h);
        expect(h.calls).toEqual(["uninstalled"]);
    });
    it("tolerates malformed body", async () => {
        const h = spyHooks();
        const r = await handlePrivacyWebhook({ shopId: SHOP, topic: "customers/redact", rawBody: "not json", receivedAt: "t" }, h);
        expect(r.accepted).toBe(true);
        expect(h.calls).toEqual(["redact_customer:null"]);
    });
    it("noop hooks never throw", async () => {
        const r = await handlePrivacyWebhook({ shopId: SHOP, topic: "shop/redact", rawBody: "{}", receivedAt: "t" }, noopPrivacyHooks());
        expect(r.accepted).toBe(true);
    });
});
//# sourceMappingURL=privacy.test.js.map
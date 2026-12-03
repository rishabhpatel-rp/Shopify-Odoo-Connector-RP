import { describe, expect, it } from "vitest";
import { bridgeActionToOperation, bridgeModelToEntityType, MemoryBridgeReplayStore, signBridgePayload, verifyBridgePush, verifyBridgeSignature, } from "./signed-push.js";
const SECRET = "test-bridge-secret";
const shopId = "shop-a.myshopify.com";
function makeReq(over = {}) {
    const timestamp = over.timestamp ?? String(Math.floor(Date.now() / 1000));
    const nonce = over.nonce ?? "nonce-1";
    const body = over.body ??
        JSON.stringify({ shopId, model: "product.template", odooId: 5, action: "write", changedFields: ["name"], companyId: 1 });
    const signature = over.signature ?? `v1=${signBridgePayload(SECRET, timestamp, nonce, body)}`;
    return { shopId: over.shopId ?? shopId, timestamp, nonce, signature, rawBody: body };
}
const resolveSecret = async (s) => (s === shopId ? SECRET : null);
describe("verifyBridgeSignature", () => {
    it("accepts correct hex HMAC with v1= prefix", () => {
        const ts = "1700000000";
        const nonce = "n";
        const body = "{}";
        const sig = `v1=${signBridgePayload(SECRET, ts, nonce, body)}`;
        expect(verifyBridgeSignature(SECRET, ts, nonce, body, sig)).toBe(true);
    });
    it("rejects tampered body / wrong secret / empty", () => {
        const ts = "1700000000";
        const nonce = "n";
        const body = "{}";
        const sig = `v1=${signBridgePayload(SECRET, ts, nonce, body)}`;
        expect(verifyBridgeSignature(SECRET, ts, nonce, '{"x":1}', sig)).toBe(false);
        expect(verifyBridgeSignature("other", ts, nonce, body, sig)).toBe(false);
        expect(verifyBridgeSignature(SECRET, ts, nonce, body, "")).toBe(false);
    });
});
describe("verifyBridgePush (signed push endpoint logic)", () => {
    it("accepts a correctly signed, fresh event", async () => {
        const r = await verifyBridgePush({ ...makeReq(), resolveSecret, replayStore: new MemoryBridgeReplayStore() });
        expect(r.ok).toBe(true);
        expect(r.event?.model).toBe("product.template");
        expect(r.event?.action).toBe("write");
        expect(r.event?.odooId).toBe(5);
    });
    it("rejects bad signature", async () => {
        const r = await verifyBridgePush({ ...makeReq({ signature: "v1=deadbeef" }), resolveSecret });
        expect(r.ok).toBe(false);
        expect(r.failure).toBe("bad_signature");
    });
    it("rejects tampered raw body after signing", async () => {
        const req = makeReq();
        const r = await verifyBridgePush({ ...req, rawBody: req.rawBody.replace("product.template", "res.partner"), resolveSecret });
        expect(r.ok).toBe(false);
        expect(r.failure).toBe("bad_signature");
    });
    it("rejects stale timestamp (replay window)", async () => {
        const old = String(Math.floor(Date.now() / 1000) - 3600);
        // re-sign with the stale timestamp so signature is valid but timestamp is old
        const nonce = "n-old";
        const body = JSON.stringify({ shopId, model: "sale.order", odooId: 1, action: "create" });
        const sig = `v1=${signBridgePayload(SECRET, old, nonce, body)}`;
        const r = await verifyBridgePush({ shopId, timestamp: old, nonce, signature: sig, rawBody: body, resolveSecret });
        expect(r.ok).toBe(false);
        expect(r.failure).toBe("stale_timestamp");
    });
    it("rejects replayed nonce (second identical delivery)", async () => {
        const store = new MemoryBridgeReplayStore();
        const req = makeReq({ nonce: "replay-me" });
        const first = await verifyBridgePush({ ...req, resolveSecret, replayStore: store });
        expect(first.ok).toBe(true);
        const second = await verifyBridgePush({ ...req, resolveSecret, replayStore: store });
        expect(second.ok).toBe(false);
        expect(second.failure).toBe("replayed_nonce");
    });
    it("rejects unknown shop", async () => {
        const req = makeReq(); // signed for shop-a
        const r = await verifyBridgePush({ ...req, resolveSecret, shopId: "evil.myshopify.com" });
        // unknown shop → cannot resolve secret
        expect(r.ok).toBe(false);
        expect(["unknown_shop", "bad_signature"]).toContain(r.failure);
    });
    it("rejects shopId mismatch between header and body", async () => {
        const ts = String(Math.floor(Date.now() / 1000));
        const nonce = "n-mismatch";
        const body = JSON.stringify({ shopId: "other-shop", model: "sale.order", odooId: 1, action: "create" });
        const sig = `v1=${signBridgePayload(SECRET, ts, nonce, body)}`;
        const r = await verifyBridgePush({ shopId, timestamp: ts, nonce, signature: sig, rawBody: body, resolveSecret });
        // signature itself valid but body.shopId mismatches header shop
        expect(r.ok).toBe(false);
        expect(r.failure).toBe("unknown_shop");
    });
    it("rejects missing headers", async () => {
        expect((await verifyBridgePush({ shopId: null, timestamp: "1", nonce: "n", signature: "v1=x", rawBody: "{}", resolveSecret })).failure).toBe("missing_shop");
        expect((await verifyBridgePush({ shopId, timestamp: null, nonce: "n", signature: "v1=x", rawBody: "{}", resolveSecret })).failure).toBe("missing_timestamp");
        expect((await verifyBridgePush({ shopId, timestamp: "1", nonce: null, signature: "v1=x", rawBody: "{}", resolveSecret })).failure).toBe("missing_nonce");
        expect((await verifyBridgePush({ shopId, timestamp: "1", nonce: "n", signature: null, rawBody: "{}", resolveSecret })).failure).toBe("missing_signature");
    });
    it("rejects malformed JSON / unknown action / missing odooId", async () => {
        const ts = String(Math.floor(Date.now() / 1000));
        const mk = (body, nonce) => `v1=${signBridgePayload(SECRET, ts, nonce, body)}`;
        expect((await verifyBridgePush({ shopId, timestamp: ts, nonce: "a", signature: mk("not json", "a"), rawBody: "not json", resolveSecret })).failure).toBe("malformed");
        const badAction = JSON.stringify({ shopId, model: "sale.order", odooId: 1, action: "explode" });
        expect((await verifyBridgePush({ shopId, timestamp: ts, nonce: "b", signature: mk(badAction, "b"), rawBody: badAction, resolveSecret })).failure).toBe("malformed");
        const noId = JSON.stringify({ shopId, model: "sale.order", action: "create" });
        expect((await verifyBridgePush({ shopId, timestamp: ts, nonce: "c", signature: mk(noId, "c"), rawBody: noId, resolveSecret })).failure).toBe("malformed");
    });
});
describe("model + action mapping", () => {
    it("maps Odoo models to sync entity types", () => {
        expect(bridgeModelToEntityType("product.template")).toBe("product");
        expect(bridgeModelToEntityType("product.product")).toBe("product");
        expect(bridgeModelToEntityType("res.partner")).toBe("customer");
        expect(bridgeModelToEntityType("sale.order")).toBe("order");
        expect(bridgeModelToEntityType("stock.picking")).toBe("fulfillment");
        expect(bridgeModelToEntityType("unknown.model")).toBeNull();
    });
    it("maps actions to operations", () => {
        expect(bridgeActionToOperation("create")).toBe("create");
        expect(bridgeActionToOperation("write")).toBe("update");
        expect(bridgeActionToOperation("unlink")).toBe("delete");
    });
});
//# sourceMappingURL=signed-push.test.js.map
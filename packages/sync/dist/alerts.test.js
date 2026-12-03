import { describe, expect, it } from "vitest";
import { AlertDispatcher, MemoryAlertSender, MemoryAlertStore, isFailureSpike, isQueueStuck, isWebhookLag, } from "./alerts.js";
const shopId = "shop-a.myshopify.com";
function ev(over = {}) {
    return { shopId, type: "sync.failed", severity: "critical", message: "job failed", ...over };
}
describe("AlertDispatcher — alerts fire in drills", () => {
    it("fires matching rules for the shop; not cross-shop", async () => {
        const store = new MemoryAlertStore([
            { id: "r1", shopId, channel: "slack", target: "https://hooks.slack/x", rules: { events: ["sync.failed"] }, enabled: true },
            { id: "r2", shopId: "other-shop", channel: "slack", target: "https://hooks.slack/y", rules: {}, enabled: true },
            { id: "r3", shopId, channel: "webhook", target: "https://app/alerts", rules: { events: ["queue.stuck"] }, enabled: true },
        ]);
        const slack = new MemoryAlertSender("slack");
        const webhook = new MemoryAlertSender("webhook");
        const d = new AlertDispatcher(store, { slack, webhook });
        const deliveries = await d.emit(ev());
        expect(deliveries).toHaveLength(1); // only r1 matches type + shop
        expect(deliveries[0].ruleId).toBe("r1");
        expect(slack.sent).toHaveLength(1);
        expect(webhook.sent).toHaveLength(0);
        // cross-shop rule never fires
        expect(slack.sent[0].target).toBe("https://hooks.slack/x");
    });
    it("global rules (shopId=null) apply to any shop", async () => {
        const store = new MemoryAlertStore([{ id: "g", shopId: null, channel: "webhook", target: "https://app/alerts", rules: {}, enabled: true }]);
        const wh = new MemoryAlertSender("webhook");
        const d = new AlertDispatcher(store, { webhook: wh });
        await d.emit(ev({ shopId: "any-shop" }));
        expect(wh.sent).toHaveLength(1);
    });
    it("respects minSeverity + disabled rules + type filter", async () => {
        const store = new MemoryAlertStore([
            { id: "min", shopId, channel: "webhook", target: "t", rules: { minSeverity: "critical" }, enabled: true },
            { id: "off", shopId, channel: "webhook", target: "t", rules: {}, enabled: false },
            { id: "type", shopId, channel: "webhook", target: "t", rules: { events: ["webhook.lag"] }, enabled: true },
        ]);
        const wh = new MemoryAlertSender("webhook");
        const d = new AlertDispatcher(store, { webhook: wh });
        const deliveries = await d.emit(ev({ severity: "warning" })); // sync.failed, warning
        expect(deliveries).toHaveLength(0); // below min severity; off disabled; type mismatch
    });
    it("records delivery failure without throwing (best-effort)", async () => {
        const store = new MemoryAlertStore([{ id: "x", shopId, channel: "webhook", target: "t", rules: {}, enabled: true }]);
        const failing = { channel: "webhook", async send() { throw new Error("boom"); } };
        const d = new AlertDispatcher(store, { webhook: failing });
        const deliveries = await d.emit(ev());
        expect(deliveries[0].ok).toBe(false);
        expect(deliveries[0].error).toContain("boom");
    });
    it("missing sender → E_ALERT_NO_SENDER, not throw", async () => {
        const store = new MemoryAlertStore([{ id: "x", shopId, channel: "email", target: "a@b.c", rules: {}, enabled: true }]);
        const d = new AlertDispatcher(store, {});
        const deliveries = await d.emit(ev());
        expect(deliveries[0].ok).toBe(false);
        expect(deliveries[0].error).toBe("E_ALERT_NO_SENDER");
    });
    it("sync.dead_letter + ssrf.blocked + reconciliation.gaps event types supported", async () => {
        const store = new MemoryAlertStore([{ id: "x", shopId, channel: "webhook", target: "t", rules: {}, enabled: true }]);
        const wh = new MemoryAlertSender("webhook");
        const d = new AlertDispatcher(store, { webhook: wh });
        await d.emit(ev({ type: "sync.dead_letter" }));
        await d.emit(ev({ type: "ssrf.blocked", severity: "critical" }));
        await d.emit(ev({ type: "reconciliation.gaps", severity: "warning" }));
        expect(wh.sent.map((s) => s.event.type)).toEqual(["sync.dead_letter", "ssrf.blocked", "reconciliation.gaps"]);
    });
});
describe("signal evaluation (§17)", () => {
    it("failure spike", () => {
        const now = 1_000_000;
        expect(isFailureSpike([now - 100, now - 200, now - 300], now, 1000, 3)).toBe(true);
        expect(isFailureSpike([now - 100, now - 5000], now, 1000, 3)).toBe(false);
    });
    it("queue stuck", () => {
        expect(isQueueStuck(120_000, 60_000)).toBe(true);
        expect(isQueueStuck(10_000, 60_000)).toBe(false);
        expect(isQueueStuck(null, 60_000)).toBe(false);
    });
    it("webhook lag", () => {
        expect(isWebhookLag(120_000, 60_000)).toBe(true);
        expect(isWebhookLag(null, 60_000)).toBe(false);
    });
});
//# sourceMappingURL=alerts.test.js.map
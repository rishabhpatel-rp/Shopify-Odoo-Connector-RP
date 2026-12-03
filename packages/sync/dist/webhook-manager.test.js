import { describe, expect, it } from "vitest";
import { WebhookManager } from "./webhook-manager.js";
describe("WebhookManager (§22.4)", () => {
    it("diffs canonical vs registered: create/update/delete; keeps compliance", () => {
        const wm = new WebhookManager("2026-10");
        wm.setCanonical("orders/create", "https://app/webhooks/app");
        wm.setCanonical("products/update", "https://app/webhooks/app");
        const current = [
            { id: "1", topic: "orders/create", callbackUrl: "https://app/webhooks/app", apiVersion: "2026-10" },
            { id: "2", topic: "products/update", callbackUrl: "https://OLD/webhooks/app", apiVersion: "2026-10" },
            { id: "3", topic: "orders/delete", callbackUrl: "https://app/webhooks/app", apiVersion: "2026-10" },
            { id: "4", topic: "customers/redact", callbackUrl: "https://app/webhooks/compliance", apiVersion: "2026-10" },
        ];
        const changes = wm.diff(current);
        expect(changes).toContainEqual({ action: "update", id: "2", subscription: { topic: "products/update", callbackUrl: "https://app/webhooks/app", apiVersion: "2026-10" } });
        expect(changes).toContainEqual({ action: "delete", id: "3" });
        expect(changes.some((c) => c.action === "create")).toBe(false);
        expect(changes.some((c) => c.action === "delete" && c.id === "4")).toBe(false);
    });
    it("sync applies diff via injected admin API + logs", async () => {
        const wm = new WebhookManager();
        wm.setCanonical("orders/create", "https://app/webhooks/app");
        const log = [];
        const created = [];
        await wm.sync({
            listCurrent: async () => [],
            create: async (s) => void created.push(s),
            update: async () => { },
            remove: async () => { },
            log: (c) => void log.push(c),
        });
        expect(created.length).toBe(1);
        expect(log.length).toBe(1);
    });
});
//# sourceMappingURL=webhook-manager.test.js.map
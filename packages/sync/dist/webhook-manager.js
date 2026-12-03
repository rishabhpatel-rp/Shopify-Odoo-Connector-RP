export const COMPLIANCE_TOPICS = ["customers/data_request", "customers/redact", "shop/redact"];
/** Slash-form topics as used in shopify.app.toml / WebhookSubscriptionTopic. */
export const APP_TOPICS = ["app/uninstalled", "app/scopes_update", "app/subscriptions/update", "shop/update"];
export class WebhookManager {
    apiVersion;
    canonical = new Map();
    constructor(apiVersion = "2026-10") {
        this.apiVersion = apiVersion;
    }
    setCanonical(topic, callbackUrl, apiVersion = this.apiVersion) {
        this.canonical.set(topic, { topic, callbackUrl, apiVersion });
    }
    canonicalList() {
        return [...this.canonical.values()];
    }
    diff(current) {
        const changes = [];
        const currentByTopic = new Map();
        for (const c of current)
            currentByTopic.set(c.topic, c);
        for (const [topic, want] of this.canonical) {
            const have = currentByTopic.get(topic);
            if (!have) {
                changes.push({ action: "create", subscription: want });
            }
            else if (have.callbackUrl !== want.callbackUrl || (want.apiVersion && have.apiVersion !== want.apiVersion)) {
                changes.push({ action: "update", id: have.id, subscription: want });
            }
        }
        for (const c of current) {
            if (!this.canonical.has(c.topic) && !COMPLIANCE_TOPICS.includes(c.topic)) {
                changes.push({ action: "delete", id: c.id });
            }
        }
        return changes;
    }
    async sync(deps) {
        const current = await deps.listCurrent();
        const changes = this.diff(current);
        for (const ch of changes) {
            deps.log?.(ch);
            if (ch.action === "create")
                await deps.create(ch.subscription);
            else if (ch.action === "update")
                await deps.update(ch.id, ch.subscription);
            else
                await deps.remove(ch.id);
        }
        return changes;
    }
}
//# sourceMappingURL=webhook-manager.js.map
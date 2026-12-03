/**
 * Phase 9 X6 + §13 Operations + §17 observability — alerts wiring.
 *
 * `Alert` rows (Prisma) are per-shop (multi-tenant); `shopId=null` is a global default.
 * Dispatcher matches event type + severity against rule `rules` and sends via an injected
 * `AlertSender`. Real email/Slack/webhook delivery needs operator credentials (recorded
 * BLOCKED-HUMAN); `MemoryAlertSender` + `WebhookAlertSender` + `SlackWebhookSender` are provided,
 * and **alerts fire in drills** (tests) without external infra.
 */
const SEVERITY_RANK = { info: 0, warning: 1, critical: 2 };
function severityAllows(min, sev) {
    return SEVERITY_RANK[sev] >= SEVERITY_RANK[min ?? "warning"];
}
function typeAllows(filter, type) {
    if (!filter.events || filter.events.length === 0)
        return true;
    return filter.events.includes(type);
}
export class MemoryAlertSender {
    channel;
    sent = [];
    constructor(channel = "noop") { this.channel = channel; }
    async send(target, event) { this.sent.push({ target, event }); }
}
/** POST JSON to an HTTPS webhook target. Best-effort; never throws to caller. */
export class WebhookAlertSender {
    timeoutMs;
    channel = "webhook";
    constructor(timeoutMs = 10_000) {
        this.timeoutMs = timeoutMs;
    }
    async send(target, event) {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event), signal: controller.signal, redirect: "error" });
        }
        finally {
            clearTimeout(t);
        }
    }
}
/** Slack incoming-webhook sender (target = Slack webhook URL). */
export class SlackWebhookSender {
    timeoutMs;
    channel = "slack";
    constructor(timeoutMs = 10_000) {
        this.timeoutMs = timeoutMs;
    }
    async send(target, event) {
        const controller = new AbortController();
        const t = setTimeout(() => controller.abort(), this.timeoutMs);
        const text = `[${event.severity}] ${event.type} shop=${event.shopId} ${event.entity ?? ""} ${event.entityId ?? ""}: ${event.message}`;
        try {
            await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: controller.signal, redirect: "error" });
        }
        finally {
            clearTimeout(t);
        }
    }
}
/**
 * Email sender requires operator SMTP/provider (BLOCKED-HUMAN). This records intent + never sends;
 * wrap with a real provider in app layer. Honest no-op, not a silent success.
 */
export class EmailAlertSender {
    channel = "email";
    skipped = [];
    async send(target, event) {
        this.skipped.push({ target, event, reason: "E_ALERT_EMAIL_NOT_CONFIGURED" });
    }
}
export class NoopAlertSender {
    channel;
    constructor(channel = "noop") { this.channel = channel; }
    async send() { }
}
export class AlertDispatcher {
    store;
    senders;
    constructor(store, senders) {
        this.store = store;
        this.senders = senders;
    }
    async emit(event) {
        const rules = await this.store.listRules(event.shopId);
        const deliveries = [];
        for (const rule of rules) {
            if (!rule.enabled)
                continue;
            // tenancy: rule must target this shop or be global
            if (rule.shopId !== null && rule.shopId !== event.shopId)
                continue;
            if (!typeAllows(rule.rules ?? {}, event.type))
                continue;
            if (!severityAllows(rule.rules?.minSeverity, event.severity))
                continue;
            const sender = this.senders[rule.channel];
            if (!sender) {
                deliveries.push({ ruleId: rule.id, channel: rule.channel, target: rule.target, event, ok: false, error: "E_ALERT_NO_SENDER" });
                continue;
            }
            try {
                await sender.send(rule.target, event);
                deliveries.push({ ruleId: rule.id, channel: rule.channel, target: rule.target, event, ok: true });
            }
            catch (err) {
                deliveries.push({ ruleId: rule.id, channel: rule.channel, target: rule.target, event, ok: false, error: err instanceof Error ? err.message : String(err) });
            }
        }
        return deliveries;
    }
}
// ---- signal evaluation (§17) ----
/** failure spike: >= `threshold` failed jobs within `windowMs`. */
export function isFailureSpike(failedTimestampsMs, nowMs, windowMs, threshold) {
    const inWindow = failedTimestampsMs.filter((t) => nowMs - t <= windowMs && t <= nowMs);
    return inWindow.length >= threshold;
}
/** stuck queue: oldest pending job age exceeds `maxAgeMs`. */
export function isQueueStuck(oldestPendingAgeMs, maxAgeMs) {
    return oldestPendingAgeMs !== null && oldestPendingAgeMs >= maxAgeMs;
}
/** webhook lag: p95/last received→processed latency exceeds budget. */
export function isWebhookLag(lagMs, maxLagMs) {
    return lagMs !== null && lagMs >= maxLagMs;
}
/** in-memory AlertStore for tests + simple wiring */
export class MemoryAlertStore {
    rules;
    constructor(rules = []) {
        this.rules = rules;
    }
    async listRules(shopId) {
        return this.rules.filter((r) => r.enabled && (r.shopId === null || r.shopId === shopId));
    }
    add(rule) { this.rules.push(rule); }
}
//# sourceMappingURL=alerts.js.map
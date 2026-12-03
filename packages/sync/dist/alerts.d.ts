/**
 * Phase 9 X6 + §13 Operations + §17 observability — alerts wiring.
 *
 * `Alert` rows (Prisma) are per-shop (multi-tenant); `shopId=null` is a global default.
 * Dispatcher matches event type + severity against rule `rules` and sends via an injected
 * `AlertSender`. Real email/Slack/webhook delivery needs operator credentials (recorded
 * BLOCKED-HUMAN); `MemoryAlertSender` + `WebhookAlertSender` + `SlackWebhookSender` are provided,
 * and **alerts fire in drills** (tests) without external infra.
 */
export type AlertChannel = "email" | "slack" | "webhook" | "noop";
export type AlertEventType = "sync.failed" | "sync.dead_letter" | "queue.stuck" | "failure.spike" | "webhook.lag" | "odoo.unreachable" | "reconciliation.gaps" | "ssrf.blocked" | "bridge.signature_invalid" | "privacy.request" | "app.uninstalled";
export type AlertSeverity = "info" | "warning" | "critical";
export interface AlertRuleFilter {
    /** restrict to these event types; empty/omitted = all */
    events?: AlertEventType[];
    /** minimum severity to fire; default "warning" */
    minSeverity?: AlertSeverity;
}
export interface AlertRule {
    id: string;
    shopId: string | null;
    channel: AlertChannel;
    target: string;
    rules: AlertRuleFilter;
    enabled: boolean;
}
export interface AlertEvent {
    shopId: string;
    type: AlertEventType;
    severity: AlertSeverity;
    message: string;
    entity?: string;
    entityId?: string;
    jobId?: string;
    /** no secrets/PII */
    meta?: Record<string, unknown>;
    at?: string;
}
export interface AlertSender {
    readonly channel: AlertChannel;
    send(target: string, event: AlertEvent): Promise<void>;
}
export interface AlertStore {
    /** active rules for shop + global; shopId=null rules are global defaults */
    listRules(shopId: string): Promise<AlertRule[]>;
}
export interface AlertDelivery {
    ruleId: string;
    channel: AlertChannel;
    target: string;
    event: AlertEvent;
    ok: boolean;
    error?: string;
}
export declare class MemoryAlertSender implements AlertSender {
    readonly channel: AlertChannel;
    readonly sent: Array<{
        target: string;
        event: AlertEvent;
    }>;
    constructor(channel?: AlertChannel);
    send(target: string, event: AlertEvent): Promise<void>;
}
/** POST JSON to an HTTPS webhook target. Best-effort; never throws to caller. */
export declare class WebhookAlertSender implements AlertSender {
    private readonly timeoutMs;
    readonly channel: AlertChannel;
    constructor(timeoutMs?: number);
    send(target: string, event: AlertEvent): Promise<void>;
}
/** Slack incoming-webhook sender (target = Slack webhook URL). */
export declare class SlackWebhookSender implements AlertSender {
    private readonly timeoutMs;
    readonly channel: AlertChannel;
    constructor(timeoutMs?: number);
    send(target: string, event: AlertEvent): Promise<void>;
}
/**
 * Email sender requires operator SMTP/provider (BLOCKED-HUMAN). This records intent + never sends;
 * wrap with a real provider in app layer. Honest no-op, not a silent success.
 */
export declare class EmailAlertSender implements AlertSender {
    readonly channel: AlertChannel;
    readonly skipped: Array<{
        target: string;
        event: AlertEvent;
        reason: string;
    }>;
    send(target: string, event: AlertEvent): Promise<void>;
}
export declare class NoopAlertSender implements AlertSender {
    readonly channel: AlertChannel;
    constructor(channel?: AlertChannel);
    send(): Promise<void>;
}
export declare class AlertDispatcher {
    private readonly store;
    private readonly senders;
    constructor(store: AlertStore, senders: Partial<Record<AlertChannel, AlertSender>>);
    emit(event: AlertEvent): Promise<AlertDelivery[]>;
}
/** failure spike: >= `threshold` failed jobs within `windowMs`. */
export declare function isFailureSpike(failedTimestampsMs: number[], nowMs: number, windowMs: number, threshold: number): boolean;
/** stuck queue: oldest pending job age exceeds `maxAgeMs`. */
export declare function isQueueStuck(oldestPendingAgeMs: number | null, maxAgeMs: number): boolean;
/** webhook lag: p95/last received→processed latency exceeds budget. */
export declare function isWebhookLag(lagMs: number | null, maxLagMs: number): boolean;
/** in-memory AlertStore for tests + simple wiring */
export declare class MemoryAlertStore implements AlertStore {
    private rules;
    constructor(rules?: AlertRule[]);
    listRules(shopId: string): Promise<AlertRule[]>;
    add(rule: AlertRule): void;
}
//# sourceMappingURL=alerts.d.ts.map
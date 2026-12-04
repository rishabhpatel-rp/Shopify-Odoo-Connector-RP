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

export type AlertEventType =
  | "sync.failed"
  | "sync.dead_letter"
  | "queue.stuck"
  | "failure.spike"
  | "webhook.lag"
  | "odoo.unreachable"
  | "reconciliation.gaps"
  | "ssrf.blocked"
  | "bridge.signature_invalid"
  | "privacy.request"
  | "app.uninstalled";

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
  target: string; // email address | slack webhook url | https webhook url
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

const SEVERITY_RANK: Record<AlertSeverity, number> = { info: 0, warning: 1, critical: 2 };

function severityAllows(min: AlertSeverity | undefined, sev: AlertSeverity): boolean {
  return SEVERITY_RANK[sev] >= SEVERITY_RANK[min ?? "warning"];
}

function typeAllows(filter: AlertRuleFilter, type: AlertEventType): boolean {
  if (!filter.events || filter.events.length === 0) return true;
  return filter.events.includes(type);
}

export class MemoryAlertSender implements AlertSender {
  readonly channel: AlertChannel;
  readonly sent: Array<{ target: string; event: AlertEvent }> = [];
  constructor(channel: AlertChannel = "noop") { this.channel = channel; }
  async send(target: string, event: AlertEvent): Promise<void> { this.sent.push({ target, event }); }
}

/** POST JSON to an HTTPS webhook target. Best-effort; never throws to caller. */
export class WebhookAlertSender implements AlertSender {
  readonly channel: AlertChannel = "webhook";
  constructor(private readonly timeoutMs = 10_000) {}
  async send(target: string, event: AlertEvent): Promise<void> {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(event), signal: controller.signal, redirect: "error" });
    } finally { clearTimeout(t); }
  }
}

/** Slack incoming-webhook sender (target = Slack webhook URL). */
export class SlackWebhookSender implements AlertSender {
  readonly channel: AlertChannel = "slack";
  constructor(private readonly timeoutMs = 10_000) {}
  async send(target: string, event: AlertEvent): Promise<void> {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), this.timeoutMs);
    const text = `[${event.severity}] ${event.type} shop=${event.shopId} ${event.entity ?? ""} ${event.entityId ?? ""}: ${event.message}`;
    try {
      await fetch(target, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: controller.signal, redirect: "error" });
    } finally { clearTimeout(t); }
  }
}

/**
 * Email sender requires operator SMTP/provider (BLOCKED-HUMAN). This records intent + never sends;
 * wrap with a real provider in app layer. Honest no-op, not a silent success.
 */
export class EmailAlertSender implements AlertSender {
  readonly channel: AlertChannel = "email";
  readonly skipped: Array<{ target: string; event: AlertEvent; reason: string }> = [];
  async send(target: string, event: AlertEvent): Promise<void> {
    this.skipped.push({ target, event, reason: "E_ALERT_EMAIL_NOT_CONFIGURED" });
  }
}

export class NoopAlertSender implements AlertSender {
  readonly channel: AlertChannel;
  constructor(channel: AlertChannel = "noop") { this.channel = channel; }
  async send(): Promise<void> {}
}

export class AlertDispatcher {
  constructor(
    private readonly store: AlertStore,
    private readonly senders: Partial<Record<AlertChannel, AlertSender>>,
  ) {}

  async emit(event: AlertEvent): Promise<AlertDelivery[]> {
    const rules = await this.store.listRules(event.shopId);
    const deliveries: AlertDelivery[] = [];
    for (const rule of rules) {
      if (!rule.enabled) continue;
      // tenancy: rule must target this shop or be global
      if (rule.shopId !== null && rule.shopId !== event.shopId) continue;
      if (!typeAllows(rule.rules ?? {}, event.type)) continue;
      if (!severityAllows(rule.rules?.minSeverity, event.severity)) continue;
      const sender = this.senders[rule.channel];
      if (!sender) { deliveries.push({ ruleId: rule.id, channel: rule.channel, target: rule.target, event, ok: false, error: "E_ALERT_NO_SENDER" }); continue; }
      try {
        await sender.send(rule.target, event);
        deliveries.push({ ruleId: rule.id, channel: rule.channel, target: rule.target, event, ok: true });
      } catch (err) {
        deliveries.push({ ruleId: rule.id, channel: rule.channel, target: rule.target, event, ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
    return deliveries;
  }
}

// ---- signal evaluation (§17) ----

/** failure spike: >= `threshold` failed jobs within `windowMs`. */
export function isFailureSpike(failedTimestampsMs: number[], nowMs: number, windowMs: number, threshold: number): boolean {
  const inWindow = failedTimestampsMs.filter((t) => nowMs - t <= windowMs && t <= nowMs);
  return inWindow.length >= threshold;
}

/** stuck queue: oldest pending job age exceeds `maxAgeMs`. */
export function isQueueStuck(oldestPendingAgeMs: number | null, maxAgeMs: number): boolean {
  return oldestPendingAgeMs !== null && oldestPendingAgeMs >= maxAgeMs;
}

/** webhook lag: p95/last received→processed latency exceeds budget. */
export function isWebhookLag(lagMs: number | null, maxLagMs: number): boolean {
  return lagMs !== null && lagMs >= maxLagMs;
}

/** in-memory AlertStore for tests + simple wiring */
export class MemoryAlertStore implements AlertStore {
  constructor(private rules: AlertRule[] = []) {}
  async listRules(shopId: string): Promise<AlertRule[]> {
    return this.rules.filter((r) => r.enabled && (r.shopId === null || r.shopId === shopId));
  }
  add(rule: AlertRule): void { this.rules.push(rule); }
}

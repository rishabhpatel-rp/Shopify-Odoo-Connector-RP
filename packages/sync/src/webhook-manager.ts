export interface WebhookSubscription {
  topic: string;
  callbackUrl: string;
  apiVersion?: string;
}

export interface RegisteredWebhook extends WebhookSubscription {
  id: string;
}

export type WebhookChange =
  | { action: "create"; subscription: WebhookSubscription }
  | { action: "update"; id: string; subscription: WebhookSubscription }
  | { action: "delete"; id: string };

export const COMPLIANCE_TOPICS = ["customers/data_request", "customers/redact", "shop/redact"] as const;
/** Slash-form topics as used in shopify.app.toml / WebhookSubscriptionTopic. */
export const APP_TOPICS = ["app/uninstalled", "app/scopes_update", "app/subscriptions/update", "shop/update"] as const;

export class WebhookManager {
  private canonical = new Map<string, WebhookSubscription>();

  constructor(private apiVersion = "2026-10") {}

  setCanonical(topic: string, callbackUrl: string, apiVersion = this.apiVersion): void {
    this.canonical.set(topic, { topic, callbackUrl, apiVersion });
  }

  canonicalList(): WebhookSubscription[] {
    return [...this.canonical.values()];
  }

  diff(current: RegisteredWebhook[]): WebhookChange[] {
    const changes: WebhookChange[] = [];
    const currentByTopic = new Map<string, RegisteredWebhook>();
    for (const c of current) currentByTopic.set(c.topic, c);

    for (const [topic, want] of this.canonical) {
      const have = currentByTopic.get(topic);
      if (!have) {
        changes.push({ action: "create", subscription: want });
      } else if (have.callbackUrl !== want.callbackUrl || (want.apiVersion && have.apiVersion !== want.apiVersion)) {
        changes.push({ action: "update", id: have.id, subscription: want });
      }
    }
    for (const c of current) {
      if (!this.canonical.has(c.topic) && !COMPLIANCE_TOPICS.includes(c.topic as (typeof COMPLIANCE_TOPICS)[number])) {
        changes.push({ action: "delete", id: c.id });
      }
    }
    return changes;
  }

  async sync(deps: {
    listCurrent: () => Promise<RegisteredWebhook[]>;
    create: (s: WebhookSubscription) => Promise<void>;
    update: (id: string, s: WebhookSubscription) => Promise<void>;
    remove: (id: string) => Promise<void>;
    log?: (change: WebhookChange) => void;
  }): Promise<WebhookChange[]> {
    const current = await deps.listCurrent();
    const changes = this.diff(current);
    for (const ch of changes) {
      deps.log?.(ch);
      if (ch.action === "create") await deps.create(ch.subscription);
      else if (ch.action === "update") await deps.update(ch.id, ch.subscription);
      else await deps.remove(ch.id);
    }
    return changes;
  }
}

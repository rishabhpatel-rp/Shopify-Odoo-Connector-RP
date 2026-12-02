import { createHash } from "node:crypto";
import { verifyShopifyWebhookHmac } from "./webhook-hmac.js";

/** Headers Shopify sends on webhooks (lowercase keys after normalization). */
export interface ShopifyWebhookHeaders {
  "x-shopify-hmac-sha256"?: string;
  "x-shopify-shop-domain"?: string;
  "x-shopify-topic"?: string;
  "x-shopify-webhook-id"?: string;
  "x-shopify-api-version"?: string;
  [key: string]: string | undefined;
}

export const PRIVACY_TOPICS = ["customers/data_request", "customers/redact", "shop/redact"] as const;
export type PrivacyTopic = (typeof PRIVACY_TOPICS)[number];

export const UNINSTALL_TOPIC = "app/uninstalled" as const;
export const SCOPES_UPDATE_TOPIC = "app/scopes_update" as const;

export type WebhookAcceptance =
  | { ok: true; duplicate: boolean }
  | { ok: false; status: 401 | 400; reason: string };

export interface WebhookDedupeStore {
  /** Returns true if this webhook id was already seen (and records it atomically). */
  seenOrRecord(webhookId: string, topic: string, shopId: string): Promise<boolean>;
}

export interface WebhookSink {
  /** Persist raw event for async processing. Must not throw on duplicate. */
  persist(event: PersistedWebhook): Promise<void>;
}

export interface PersistedWebhook {
  shopId: string;
  topic: string;
  webhookId: string;
  rawBody: string;
  receivedAt: string;
}

export interface WebhookJobQueue {
  /** Enqueue async processing. Keyed for per-record serialization by caller. */
  enqueue(job: { shopId: string; topic: string; webhookId: string }): Promise<void>;
}

export interface ReceiveWebhookInput {
  rawBody: string;
  headers: ShopifyWebhookHeaders;
  secret: string;
  dedupe: WebhookDedupeStore;
  sink?: WebhookSink;
  queue?: WebhookJobQueue;
  now?: () => string;
}

/**
 * Framework-agnostic webhook intake:
 * verify HMAC on raw body → derive shop → dedupe by webhook id → persist → enqueue → accept.
 * HTTP layer returns 200 fast for accepted/duplicate, 401 for bad HMAC.
 */
export async function receiveShopifyWebhook(input: ReceiveWebhookInput): Promise<WebhookAcceptance> {
  const hmac = input.headers["x-shopify-hmac-sha256"];
  if (!verifyShopifyWebhookHmac(input.rawBody, hmac, input.secret)) {
    return { ok: false, status: 401, reason: "invalid HMAC" };
  }

  const shopId = (input.headers["x-shopify-shop-domain"] ?? "").trim();
  const topic = (input.headers["x-shopify-topic"] ?? "").trim();
  const webhookId = (input.headers["x-shopify-webhook-id"] ?? "").trim();
  if (!shopId || !topic) return { ok: false, status: 400, reason: "missing shop domain or topic" };

  // Shopify always sends X-Shopify-Webhook-Id; fall back to a body hash key if absent.
  const eventKey = webhookId || `${topic}:${bodyHash(input.rawBody)}`;
  // Scope dedupe by shopId so a webhook id can never collide across tenants.
  const scopedDedupeKey = `${shopId}:${eventKey}`;

  const already = await input.dedupe.seenOrRecord(scopedDedupeKey, topic, shopId);
  if (already) return { ok: true, duplicate: true };

  const receivedAt = (input.now ?? (() => new Date().toISOString()))();
  const event: PersistedWebhook = { shopId, topic, webhookId: eventKey, rawBody: input.rawBody, receivedAt };

  if (input.sink) await input.sink.persist(event);
  if (input.queue) await input.queue.enqueue({ shopId, topic, webhookId: eventKey });

  return { ok: true, duplicate: false };
}

function bodyHash(body: string): string {
  return createHash("sha256").update(body, "utf8").digest("hex");
}

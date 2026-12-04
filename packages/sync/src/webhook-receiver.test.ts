import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { receiveShopifyWebhook, type WebhookDedupeStore, type WebhookSink, type WebhookJobQueue } from "./webhook-receiver.js";

const SECRET = "test-app-secret";
const SHOP = "demo.myshopify.com";
const BODY = JSON.stringify({ id: 123 });

function sign(body: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(Buffer.from(body, "utf8")).digest("base64");
}

function memDedupe(): WebhookDedupeStore & { seen: Set<string> } {
  const seen = new Set<string>();
  return {
    seen,
    async seenOrRecord(id) {
      if (seen.has(id)) return true;
      seen.add(id);
      return false;
    },
  };
}

function headers(extra: Record<string, string> = {}) {
  return {
    "x-shopify-hmac-sha256": sign(BODY),
    "x-shopify-shop-domain": SHOP,
    "x-shopify-topic": "orders/create",
    "x-shopify-webhook-id": "wh-1",
    ...extra,
  };
}

describe("receiveShopifyWebhook", () => {
  it("rejects invalid HMAC with 401 and does not enqueue", async () => {
    const dedupe = memDedupe();
    const enqueued: unknown[] = [];
    const queue: WebhookJobQueue = { enqueue: async (j) => { enqueued.push(j); } };
    const res = await receiveShopifyWebhook({ rawBody: BODY, headers: headers({ "x-shopify-hmac-sha256": sign(BODY, "nope") }), secret: SECRET, dedupe, queue });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.status).toBe(401);
    expect(enqueued).toHaveLength(0);
    expect(dedupe.seen.size).toBe(0);
  });

  it("accepts valid HMAC, persists, enqueues once", async () => {
    const dedupe = memDedupe();
    const persisted: unknown[] = [];
    const enqueued: unknown[] = [];
    const sink: WebhookSink = { persist: async (e) => { persisted.push(e); } };
    const queue: WebhookJobQueue = { enqueue: async (j) => { enqueued.push(j); } };
    const res = await receiveShopifyWebhook({ rawBody: BODY, headers: headers(), secret: SECRET, dedupe, sink, queue, now: () => "2026-12-02T00:00:00Z" });
    expect(res).toEqual({ ok: true, duplicate: false });
    expect(persisted).toHaveLength(1);
    expect(enqueued).toEqual([{ shopId: SHOP, topic: "orders/create", webhookId: "wh-1" }]);
  });

  it("dedupes duplicate webhook id (no double enqueue)", async () => {
    const dedupe = memDedupe();
    const enqueued: unknown[] = [];
    const queue: WebhookJobQueue = { enqueue: async (j) => { enqueued.push(j); } };
    const first = await receiveShopifyWebhook({ rawBody: BODY, headers: headers(), secret: SECRET, dedupe, queue });
    const second = await receiveShopifyWebhook({ rawBody: BODY, headers: headers(), secret: SECRET, dedupe, queue });
    expect(first).toEqual({ ok: true, duplicate: false });
    expect(second).toEqual({ ok: true, duplicate: true });
    expect(enqueued).toHaveLength(1);
  });

  it("isolates tenants: same webhook id across shops is not a cross-tenant duplicate", async () => {
    const dedupe = memDedupe();
    const enqueued: { shopId: string }[] = [];
    const queue: WebhookJobQueue = { enqueue: async (j) => { enqueued.push(j); } };
    const a = await receiveShopifyWebhook({ rawBody: BODY, headers: headers(), secret: SECRET, dedupe, queue });
    const b = await receiveShopifyWebhook({ rawBody: BODY, headers: headers({ "x-shopify-shop-domain": "other.myshopify.com" }), secret: SECRET, dedupe, queue });
    expect(a).toEqual({ ok: true, duplicate: false });
    expect(b).toEqual({ ok: true, duplicate: false });
    expect(enqueued.map((e) => e.shopId)).toEqual([SHOP, "other.myshopify.com"]);
  });

  it("rejects missing shop domain/topic with 400", async () => {
    const dedupe = memDedupe();
    const res = await receiveShopifyWebhook({ rawBody: BODY, headers: headers({ "x-shopify-shop-domain": "" }), secret: SECRET, dedupe });
    expect(res.ok).toBe(false);
    expect(res.ok === false && res.status).toBe(400);
  });
});

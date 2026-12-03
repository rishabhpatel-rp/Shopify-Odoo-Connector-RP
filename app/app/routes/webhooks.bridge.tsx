import type { ActionFunctionArgs } from "react-router";
import { decryptBridgeSecret } from "@shopify-odoo/odoo-client";
import {
  verifyBridgePush,
  bridgeModelToEntityType,
  bridgeActionToOperation,
  type BridgeVerifyFailure,
} from "@shopify-odoo/sync";
import prisma from "../db.server";
import { enqueueSyncJob } from "../persistence.server";
import { PrismaBridgeReplayStore } from "../prisma-bridge-replay-store.server";

/**
 * Phase 9 §6.4 — companion Odoo module **signed-push endpoint**.
 *
 * POST /webhooks/bridge  (NOT under /webhooks/sync; separate HMAC contract; no Shopify auth).
 * Verifies HMAC-SHA256 + timestamp + replay protection against `OdooConnection.bridgeSecretEnc`,
 * then enqueues a sync job (source=webhook, operation=create|update|delete). Idempotent downstream.
 *
 * Responses: 200 accepted · 202 accepted-but-ignored (unknown model) · 400 malformed ·
 * 401 signature/timestamp/replay rejected · 404 unknown shop · 503 bridge not configured.
 * Never returns secrets; never trusts the pushed payload as source-of-truth.
 */

// durable replay protection (WebhookEvent) + downstream job idempotency; replay cannot create duplicates.
const replayStore = new PrismaBridgeReplayStore();

const BRIDGE_HEADERS = {
  shop: "x-shopify-bridge-shop",
  timestamp: "x-shopify-bridge-timestamp",
  nonce: "x-shopify-bridge-nonce",
  signature: "x-shopify-bridge-signature",
} as const;

export const action = async ({ request }: ActionFunctionArgs): Promise<Response> => {
  if (request.method !== "POST") return json({ error: "E_BRIDGE_METHOD" }, 405);

  const rawBody = await request.text();
  const h = request.headers;

  const shopId = h.get(BRIDGE_HEADERS.shop);
  const timestamp = h.get(BRIDGE_HEADERS.timestamp);
  const nonce = h.get(BRIDGE_HEADERS.nonce);
  const signature = h.get(BRIDGE_HEADERS.signature);

  const resolveSecret = async (sid: string): Promise<string | null> => {
    // find a shop with a configured bridge secret (multi-tenant; never cross-shop)
    const conn = await prisma.odooConnection.findFirst({
      where: { shopId: sid, bridgeSecretEnc: { not: null } },
      orderBy: { updatedAt: "desc" },
    });
    if (!conn?.bridgeSecretEnc) return null;
    try {
      return decryptBridgeSecret(conn.bridgeSecretEnc);
    } catch {
      return null;
    }
  };

  const result = await verifyBridgePush({
    shopId, timestamp, nonce, signature, rawBody, resolveSecret, replayStore,
  });

  if (!result.ok || !result.event) {
    const failure = result.failure ?? "malformed";
    return json({ error: `E_BRIDGE_${failure.toUpperCase()}`, failure }, statusFor(failure));
  }

  const event = result.event;
  const entityType = bridgeModelToEntityType(event.model);
  if (!entityType) {
    // verified but we don't act on this model
    return json({ ok: true, ignored: true, model: event.model }, 202);
  }

  const operation = bridgeActionToOperation(event.action);
  // entity id: prefer connector link (xShopifyId) for Shopify-keyed entities; else Odoo id for reverse flows.
  const entityId =
    event.xShopifyId && event.xShopifyId.trim() !== ""
      ? event.xShopifyId
      : `odoo:${event.model}:${event.odooId}`;

  try {
    await enqueueSyncJob({
      shopId: event.shopId,
      entityType,
      entityId,
      direction: "odoo_to_shopify",
      source: "webhook",
      operation,
      topic: `bridge.${event.model}.${event.action}`,
      webhookId: `bridge:${event.model}:${event.odooId}:${event.action}:${event.occurredAt ?? timestamp ?? ""}`,
      payload: {
        bridge: true,
        model: event.model,
        odooId: event.odooId,
        action: event.action,
        xShopifyId: event.xShopifyId ?? null,
        companyId: event.companyId ?? null,
        changedFields: event.changedFields ?? [],
        // snapshot is a hint only; handler re-reads Odoo source-of-truth
        hint: event.payload ?? null,
      },
      // idempotency: same event redelivered → same key (also replay-protected upstream)
      idempotencyKey: `bridge:${event.shopId}:${event.model}:${event.odooId}:${event.action}:${event.occurredAt ?? ""}`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return json({ error: "E_BRIDGE_ENQUEUE_FAILED", message: msg }, 500);
  }

  return json({ ok: true, entityType, operation, entityId }, 200);
};

function statusFor(failure: BridgeVerifyFailure): number {
  switch (failure) {
    case "unknown_shop": return 404;
    case "missing_secret": return 503;
    case "unknown_model": return 202;
    case "malformed": return 400;
    case "missing_shop":
    case "missing_signature":
    case "missing_timestamp":
    case "missing_nonce":
    case "bad_signature":
    case "stale_timestamp":
    case "replayed_nonce":
    default: return 401;
  }
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

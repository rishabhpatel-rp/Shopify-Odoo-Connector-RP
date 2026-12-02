import type { PrivacyTopic } from "./webhook-receiver.js";

/**
 * Privacy + uninstall webhook handling (Phase 1 stubs → reviewable; full deletion in Phase 11).
 * All handlers are idempotent, PII-minimizing, and must return success so Shopify marks delivery.
 */

export interface PrivacyWebhookContext {
  shopId: string;
  topic: PrivacyTopic | "app/uninstalled";
  rawBody: string;
  receivedAt: string;
}

export interface PrivacyHooks {
  /** customers/data_request: record request; export produced out-of-band. */
  onCustomerDataRequest(ctx: PrivacyWebhookContext, customerId: string | null): Promise<void>;
  /** customers/redact: delete/redact stored customer data for this shop. */
  onCustomerRedact(ctx: PrivacyWebhookContext, customerId: string | null): Promise<void>;
  /** shop/redact: delete all data for this shop (48h after uninstall). */
  onShopRedact(ctx: PrivacyWebhookContext): Promise<void>;
  /** app/uninstalled: full cleanup incl webhook removal + credential deletion. */
  onAppUninstalled(ctx: PrivacyWebhookContext): Promise<void>;
}

export interface PrivacyResult {
  topic: string;
  accepted: boolean;
  action: string;
}

/** Dispatch a verified privacy/uninstall webhook. Never throws on already-redacted data. */
export async function handlePrivacyWebhook(
  ctx: PrivacyWebhookContext,
  hooks: PrivacyHooks,
): Promise<PrivacyResult> {
  switch (ctx.topic) {
    case "customers/data_request": {
      const customerId = extractCustomerId(ctx.rawBody);
      await hooks.onCustomerDataRequest(ctx, customerId);
      return { topic: ctx.topic, accepted: true, action: "recorded data request" };
    }
    case "customers/redact": {
      const customerId = extractCustomerId(ctx.rawBody);
      await hooks.onCustomerRedact(ctx, customerId);
      return { topic: ctx.topic, accepted: true, action: "redacted customer" };
    }
    case "shop/redact": {
      await hooks.onShopRedact(ctx);
      return { topic: ctx.topic, accepted: true, action: "redacted shop" };
    }
    case "app/uninstalled": {
      await hooks.onAppUninstalled(ctx);
      return { topic: ctx.topic, accepted: true, action: "uninstalled + cleaned up" };
    }
    default:
      return { topic: ctx.topic, accepted: true, action: "noop" };
  }
}

function extractCustomerId(rawBody: string): string | null {
  try {
    const parsed = JSON.parse(rawBody) as { customer?: { id?: number | string }; customer_id?: number | string };
    const id = parsed.customer?.id ?? parsed.customer_id;
    return id === undefined || id === null ? null : String(id);
  } catch {
    return null;
  }
}

/** In-memory no-op hooks for stubs/tests; real persistence injected in Phase 11. */
export function noopPrivacyHooks(): PrivacyHooks {
  return {
    onCustomerDataRequest: async () => {},
    onCustomerRedact: async () => {},
    onShopRedact: async () => {},
    onAppUninstalled: async () => {},
  };
}

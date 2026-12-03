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
export declare function handlePrivacyWebhook(ctx: PrivacyWebhookContext, hooks: PrivacyHooks): Promise<PrivacyResult>;
/** In-memory no-op hooks for stubs/tests; real persistence injected in Phase 11. */
export declare function noopPrivacyHooks(): PrivacyHooks;
//# sourceMappingURL=privacy.d.ts.map
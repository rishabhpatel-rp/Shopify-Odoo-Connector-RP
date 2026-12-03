/**
 * Phase 9 §6.4 — companion Odoo module **signed push** verification.
 *
 * Wire contract (emitted by `odoo_module/shopify_connector_bridge`):
 *   POST /webhooks/bridge
 *   X-Shopify-Bridge-Shop: <shopId>
 *   X-Shopify-Bridge-Timestamp: <unix seconds>
 *   X-Shopify-Bridge-Nonce: <random>
 *   X-Shopify-Bridge-Signature: v1=<hex HMAC-SHA256>
 *   signature = HMAC_SHA256(secret, `${timestamp}.${nonce}.${rawBody}`)
 *
 * Guarantees: constant-time compare; stale timestamp rejected; replayed nonce rejected;
 * unknown shop/model rejected; never logs secrets. `apply` still re-reads Odoo source-of-truth.
 */
export declare const BRIDGE_SIGNATURE_PREFIX = "v1=";
export declare const DEFAULT_BRIDGE_REPLAY_TOLERANCE_MS: number;
export type BridgeAction = "create" | "write" | "unlink";
export interface BridgeEvent {
    shopId: string;
    /** Odoo model, e.g. product.template | product.product | res.partner | sale.order | account.move | stock.picking */
    model: string;
    odooId: number | string;
    action: BridgeAction;
    xShopifyId?: string | null;
    companyId?: number | null;
    changedFields?: string[];
    occurredAt?: string;
    /** optional snapshot; app re-reads source-of-truth */
    payload?: Record<string, unknown> | null;
}
export type BridgeVerifyFailure = "missing_secret" | "missing_signature" | "missing_timestamp" | "missing_nonce" | "missing_shop" | "bad_signature" | "stale_timestamp" | "replayed_nonce" | "malformed" | "unknown_shop" | "unknown_model";
export interface BridgeVerifyResult {
    ok: boolean;
    failure?: BridgeVerifyFailure;
    event?: BridgeEvent;
}
/** Durable replay store (production: DB/Redis; tests: in-memory). */
export interface BridgeReplayStore {
    /** true if this nonce key was already seen */
    seen(nonceKey: string): Promise<boolean>;
    remember(nonceKey: string, ttlMs: number): Promise<void>;
}
export declare class MemoryBridgeReplayStore implements BridgeReplayStore {
    private keys;
    seen(nonceKey: string): Promise<boolean>;
    remember(nonceKey: string, ttlMs: number): Promise<void>;
}
/** canonical signed string */
export declare function bridgeSigningString(timestamp: string, nonce: string, rawBody: string): string;
/** compute signature (used by tests + reference; Odoo module computes the same) */
export declare function signBridgePayload(secret: string, timestamp: string, nonce: string, rawBody: string): string;
export declare function verifyBridgeSignature(secret: string, timestamp: string, nonce: string, rawBody: string, signatureHeader: string): boolean;
export interface VerifyBridgePushInput {
    shopId: string | null | undefined;
    timestamp: string | null | undefined;
    nonce: string | null | undefined;
    signature: string | null | undefined;
    rawBody: string;
    /** resolve shared secret for shop; null = unknown shop */
    resolveSecret: (shopId: string) => Promise<string | null>;
    replayStore?: BridgeReplayStore;
    /** tolerance window; default 5 min */
    toleranceMs?: number;
    now?: number;
}
/** Known Odoo models we act on; unknown models are accepted-but-ignored by caller. */
export declare const BRIDGE_MODELS: readonly ["product.template", "product.product", "res.partner", "sale.order", "account.move", "stock.picking"];
/** map Odoo model → connector SyncEntityType (null = ignore). */
export declare function bridgeModelToEntityType(model: string): "product" | "customer" | "order" | "fulfillment" | null;
export declare function bridgeActionToOperation(action: BridgeAction): "create" | "update" | "delete";
/** Full verify + parse. Order: shape → shop → timestamp → signature → replay. */
export declare function verifyBridgePush(input: VerifyBridgePushInput): Promise<BridgeVerifyResult>;
//# sourceMappingURL=signed-push.d.ts.map
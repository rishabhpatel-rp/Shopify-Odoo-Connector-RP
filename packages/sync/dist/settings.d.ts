/** Per-entity sync direction (plan §13 settings catalog). */
export type SyncDirection = "shopify_to_odoo" | "odoo_to_shopify" | "bidirectional" | "disabled";
/** Which system owns writes on conflict. */
export type OwnershipMaster = "shopify" | "odoo";
/** Behavior when a SKU/product/customer has no link row yet. */
export type UnmappedPolicy = "skip" | "create" | "queue_review" | "fail";
export interface EntitySyncSettings {
    enabled: boolean;
    direction: SyncDirection;
    master: OwnershipMaster;
    unmappedPolicy: UnmappedPolicy;
}
/** Overflow when Shopify option/variant limits exceeded (VERIFY exact limits Phase 4 live). */
export type VariantOptionLimitPolicy = "reject" | "truncate_options" | "split_product" | "queue_review";
export interface ProductSyncSettings extends EntitySyncSettings {
    variantOptionLimitPolicy: VariantOptionLimitPolicy;
    syncImages: boolean;
    archiveOnUnlink: boolean;
}
export interface InventorySyncSettings extends EntitySyncSettings {
    quantityField: "available_quantity" | "quantity";
    reverseSync: boolean;
}
export interface OrderSyncSettings extends EntitySyncSettings {
    triggerOn: "created" | "paid";
    autoConfirm: boolean;
    autoInvoice: boolean;
    autoRegisterPayment: boolean;
}
export interface FulfillmentSyncSettings extends EntitySyncSettings {
    notifyCustomer: boolean;
    allowPartial: boolean;
}
export interface RefundSyncSettings extends EntitySyncSettings {
    createReturnPicking: boolean;
}
export interface PayoutSyncSettings extends EntitySyncSettings {
    /** Requires read_shopify_payments* scopes (protected; off by default). */
    pollEnabled: boolean;
}
export interface CrmSyncSettings extends EntitySyncSettings {
    requireConsent: boolean;
}
export interface ConnectorSyncSettings {
    product: ProductSyncSettings;
    inventory: InventorySyncSettings;
    customer: EntitySyncSettings;
    order: OrderSyncSettings;
    fulfillment: FulfillmentSyncSettings;
    refund: RefundSyncSettings;
    payout: PayoutSyncSettings;
    metafield: EntitySyncSettings;
    metaobject: EntitySyncSettings;
    b2b: EntitySyncSettings;
    lot: EntitySyncSettings;
    crm: CrmSyncSettings;
}
export declare const DEFAULT_SYNC_SETTINGS: ConnectorSyncSettings;
//# sourceMappingURL=settings.d.ts.map
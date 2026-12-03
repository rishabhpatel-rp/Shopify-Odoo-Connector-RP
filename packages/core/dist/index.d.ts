export declare const PACKAGE_NAME: "@shopify-odoo/core";
export type ShopId = string;
export type EntityKind = "product" | "variant" | "inventory" | "order" | "refund" | "fulfillment" | "customer" | "address" | "collection" | "location" | "payout" | "metafield" | "metaobject";
export type SyncDirection = "shopify_to_odoo" | "odoo_to_shopify" | "two_way";
export type MasterSide = "shopify" | "odoo";
export interface ShopScoped {
    shopId: ShopId;
}
export * from "./tenancy.js";
//# sourceMappingURL=index.d.ts.map
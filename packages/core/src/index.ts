export const PACKAGE_NAME = "@shopify-odoo/core" as const;

export type ShopId = string;
export type EntityKind =
  | "product"
  | "variant"
  | "inventory"
  | "order"
  | "refund"
  | "fulfillment"
  | "customer"
  | "address"
  | "collection"
  | "location"
  | "payout"
  | "metafield"
  | "metaobject";

export type SyncDirection = "shopify_to_odoo" | "odoo_to_shopify" | "two_way";
export type MasterSide = "shopify" | "odoo";

export interface ShopScoped {
  shopId: ShopId;
}

export * from "./tenancy.js";

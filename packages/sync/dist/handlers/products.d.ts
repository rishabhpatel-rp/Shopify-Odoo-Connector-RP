import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { type ShopifyProductView } from "../mapping.js";
import type { ProductSyncSettings } from "../settings.js";
import type { EntitySyncHandler } from "./types.js";
/**
 * Shopify product option limits — VERIFY live merchant tier before production import (plan §10.1, docs/VERIFIED_FACTS.md).
 * Standard storefront limit is historically 3 options / 100 variants; Plus may differ.
 */
export declare const SHOPIFY_PRODUCT_OPTION_LIMIT = 3;
export declare const SHOPIFY_PRODUCT_VARIANT_SOFT_CAP = 100;
export interface ProductSyncPayload {
    direction: "odoo_to_shopify" | "shopify_to_odoo";
    odooTemplate?: OdooRecord;
    odooVariants?: OdooRecord[];
    shopifyProduct?: ShopifyProductView;
    shopifyProductGid?: string;
    /** Wave D1: create | update | delete */
    operation?: "create" | "update" | "delete";
}
export declare function computeProductOwnershipHash(view: ShopifyProductView, master: ProductSyncSettings["master"]): string;
export declare const productHandler: EntitySyncHandler<ProductSyncPayload>;
//# sourceMappingURL=products.d.ts.map
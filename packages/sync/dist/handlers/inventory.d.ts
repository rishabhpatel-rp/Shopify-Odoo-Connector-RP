import type { OdooRecord } from "@shopify-odoo/odoo-client";
import { type ShopifyInventoryView } from "../mapping.js";
import type { EntitySyncHandler, HandlerContext } from "./types.js";
export interface InventorySyncPayload {
    direction: "odoo_to_shopify" | "shopify_to_odoo";
    odooQuant?: OdooRecord;
    locationName?: string;
    shopifyLevel?: ShopifyInventoryView;
    inventoryItemGid?: string;
    locationGid?: string;
}
/**
 * Shopify inventorySetQuantities / inventoryAdjustQuantities compare field for idempotency.
 * Validated shopify-dev 2026-10: compare-and-swap field is `changeFromQuantity`; mutation `@idempotent`.
 */
export declare const INVENTORY_COMPARE_GUARD_FIELD: "changeFromQuantity";
export declare function mapOdooQuantToShopifyAdjust(quant: OdooRecord, locationName: string, quantityField: "available_quantity" | "quantity"): {
    available: number;
    locationName: string;
    compareAt: number;
};
/** R7: resolve Shopify location GID via LocationMapping when not provided. */
export declare function resolveLocationGid(ctx: HandlerContext, payload: InventorySyncPayload): string | undefined;
/** R7: Odoo warehouse → stock location id for shopify→odoo writes. */
export declare function resolveOdooStockLocationId(ctx: HandlerContext, payload: InventorySyncPayload): Promise<number | null>;
export declare const inventoryHandler: EntitySyncHandler<InventorySyncPayload>;
//# sourceMappingURL=inventory.d.ts.map
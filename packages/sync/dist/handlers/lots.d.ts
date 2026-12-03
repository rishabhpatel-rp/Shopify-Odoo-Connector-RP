import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { EntitySyncHandler } from "./types.js";
/** Nearest expiry exposure when Odoo `product_expiry` is installed (plan §10.4 / Phase 7). */
export declare const LOT_EXPIRY_METAFIELD_KEY = "nearest_lot_expiry";
export interface LotExpirySyncPayload {
    direction: "odoo_to_shopify";
    inventoryItemGid?: string;
    productVariantGid?: string;
    odooProductId: number;
    /** Pre-fetched stock.lot rows (name, expiration_date, product_id). */
    lots?: OdooRecord[];
}
export declare function nearestExpiryDate(lots: OdooRecord[]): string | null;
export declare const lotHandler: EntitySyncHandler<LotExpirySyncPayload>;
//# sourceMappingURL=lots.d.ts.map
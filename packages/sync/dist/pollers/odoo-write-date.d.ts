import type { OdooRecord } from "@shopify-odoo/odoo-client";
/** Odoo→Shopify `write_date` polling. Odoo `write_date` is naive UTC `"YYYY-MM-DD HH:MM:SS"`. */
export declare const ODOO_WRITE_DATE_CURSOR_KEY: "odooWriteDateCursor";
export interface OdooWriteDateEntity {
    entityType: string;
    odooModel: string;
    fields: string[];
    /** SyncSetting.entity key (same as entityType here). */
    settingKey: string;
}
/** Odoo→Shopify capable entities (feature-flagged per shop by SyncSetting direction). Fulfillment has its own poller. */
export declare const ODOO_WRITE_DATE_ENTITIES: readonly OdooWriteDateEntity[];
export declare function entityForOdooModel(model: string): OdooWriteDateEntity | undefined;
/** Direction strings that mean Odoo→Shopify. */
export declare function isOdooToShopifyDirection(direction: string | null | undefined): boolean;
/** Convert a UTC ISO timestamp to Odoo `"YYYY-MM-DD HH:MM:SS"`. */
export declare function odooWriteDateSince(sinceIso: string): string;
/** newest `write_date` in a batch (Odoo naive UTC string sorts lexicographically). */
export declare function newestWriteDate(records: OdooRecord[], current: string | null): string | null;
/** Shape a raw Odoo record into the entity handler payload for Odoo→Shopify. */
export declare function shapeOdooToShopifyPayload(entityType: string, rec: OdooRecord): Record<string, unknown>;
/** schedule-job entity id for a changed Odoo record. */
export declare function entityIdForRecord(rec: OdooRecord): string;
//# sourceMappingURL=odoo-write-date.d.ts.map
import type { EntitySyncHandler } from "./types.js";
/** App-owned metafield values use namespace $app (custom-data best practice; shopify.dev custom-data). */
export declare const APP_METAFIELD_NAMESPACE = "$app";
export interface MetafieldSyncValue {
    ownerId: string;
    key: string;
    value: string;
    /** Shopify metafield namespace. Default `$app` (app-owned). Merchant namespaces allowed when mapped. */
    namespace?: string;
    type?: string;
    /** Merchant-mapped Odoo field name when syncing to Odoo. */
    odooField?: string;
    odooModel?: string;
    odooId?: number;
}
export interface MetafieldSyncPayload {
    direction: "shopify_to_odoo" | "odoo_to_shopify";
    values: MetafieldSyncValue[];
}
export declare const metafieldHandler: EntitySyncHandler<MetafieldSyncPayload>;
//# sourceMappingURL=metafields.d.ts.map
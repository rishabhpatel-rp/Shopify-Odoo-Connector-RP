import type { EntitySyncHandler } from "./types.js";
/** App-owned metaobject type prefix from TOML `[metaobjects.app.*]` → `$app:type`. */
export declare function appMetaobjectType(typeKey: string): string;
export interface MetaobjectSyncPayload {
    direction: "odoo_to_shopify" | "shopify_to_odoo";
    type: string;
    handle: string;
    fields: Record<string, string>;
    odooModel?: string;
    odooId?: number;
}
export declare const metaobjectHandler: EntitySyncHandler<MetaobjectSyncPayload>;
//# sourceMappingURL=metaobjects.d.ts.map
import type { SyncQueueJobBody } from "./job-body.js";
import type { MetafieldSyncValue } from "./handlers/metafields.js";
import { APP_METAFIELD_NAMESPACE } from "./handlers/metafields.js";
import type { MetaobjectSyncPayload } from "./handlers/metaobjects.js";
/** App-owned `$app` keys defined in shopify.app.toml. Connector writes values; merchants read. */
export declare const APP_METAFIELD_ODOO_ID = "odoo_id";
export declare const APP_METAFIELD_ODOO_SYNCED_AT = "odoo_synced_at";
/**
 * Wave E4: build a `metafield` schedule job body. `$app` namespace by default (app-owned).
 * `source` defaults to `schedule`; `serializationKey` = shopId:metafield:ownerId upstream.
 */
export declare function buildMetafieldScheduleJob(input: {
    direction: "shopify_to_odoo" | "odoo_to_shopify";
    values: MetafieldSyncValue[];
    entityId?: string;
    source?: SyncQueueJobBody["source"];
    operation?: string;
}): SyncQueueJobBody;
/** Build a `metaobject` schedule job body (`$app:type` app-owned type by default). */
export declare function buildMetaobjectScheduleJob(input: {
    payload: MetaobjectSyncPayload;
    entityId?: string;
    source?: SyncQueueJobBody["source"];
    operation?: string;
}): SyncQueueJobBody;
/**
 * Wave E4 chaining: app-owned `$app.odoo_synced_at` reconcile value for a synced Shopify product.
 * Pure; caller enqueues via `enqueueSyncJob`. Only produced when metafield sync is enabled.
 */
export declare function appOwnedSyncedAtValue(ownerId: string, isoTimestamp: string, key?: string): MetafieldSyncValue;
export { APP_METAFIELD_NAMESPACE };
//# sourceMappingURL=metafield-jobs.d.ts.map
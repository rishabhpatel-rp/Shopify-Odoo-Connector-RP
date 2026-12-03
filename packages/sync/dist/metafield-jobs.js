import { APP_METAFIELD_NAMESPACE } from "./handlers/metafields.js";
import { appMetaobjectType } from "./handlers/metaobjects.js";
/** App-owned `$app` keys defined in shopify.app.toml. Connector writes values; merchants read. */
export const APP_METAFIELD_ODOO_ID = "odoo_id";
export const APP_METAFIELD_ODOO_SYNCED_AT = "odoo_synced_at";
/**
 * Wave E4: build a `metafield` schedule job body. `$app` namespace by default (app-owned).
 * `source` defaults to `schedule`; `serializationKey` = shopId:metafield:ownerId upstream.
 */
export function buildMetafieldScheduleJob(input) {
    const entityId = input.entityId ?? input.values[0]?.ownerId ?? "metafield";
    return {
        source: input.source ?? "schedule",
        entityType: "metafield",
        entityId,
        direction: input.direction,
        payload: { direction: input.direction, values: input.values },
        operation: input.operation ?? "reconcile",
    };
}
/** Build a `metaobject` schedule job body (`$app:type` app-owned type by default). */
export function buildMetaobjectScheduleJob(input) {
    const p = input.payload;
    return {
        source: input.source ?? "schedule",
        entityType: "metaobject",
        entityId: input.entityId ?? `${appMetaobjectType(p.type)}/${p.handle}`,
        direction: p.direction,
        payload: { ...p, type: appMetaobjectType(p.type) },
        operation: input.operation ?? "reconcile",
    };
}
/**
 * Wave E4 chaining: app-owned `$app.odoo_synced_at` reconcile value for a synced Shopify product.
 * Pure; caller enqueues via `enqueueSyncJob`. Only produced when metafield sync is enabled.
 */
export function appOwnedSyncedAtValue(ownerId, isoTimestamp, key = APP_METAFIELD_ODOO_SYNCED_AT) {
    return { ownerId, key, value: isoTimestamp, namespace: APP_METAFIELD_NAMESPACE, type: "date_time" };
}
export { APP_METAFIELD_NAMESPACE };
//# sourceMappingURL=metafield-jobs.js.map
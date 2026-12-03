/** W7 webhook topic registration → entity. Both slash-form and Shopify enum-form keys. */
export const WEBHOOK_TOPIC_TO_ENTITY = {
    // slash-form (shopify.dev slash topics; shopify.app.toml)
    "products/create": "product", "products/update": "product", "products/delete": "product",
    "orders/create": "order", "orders/updated": "order", "orders/cancelled": "order", "orders/paid": "order", "orders/fulfilled": "order",
    "inventory_levels/update": "inventory",
    "customers/create": "customer", "customers/update": "customer", "customers/delete": "customer",
    "refunds/create": "refund",
    // enum-form (WebhookSubscriptionTopic returned by authenticate.webhook)
    "products_create": "product", "products_update": "product", "products_delete": "product",
    "orders_create": "order", "orders_updated": "order", "orders_cancelled": "order", "orders_paid": "order", "orders_fulfilled": "order",
    "inventory_levels_update": "inventory",
    "customers_create": "customer", "customers_update": "customer", "customers_delete": "customer",
    "refunds_create": "refund",
};
/** Slash topics to register in shopify.app.toml / WebhookManager (W7). */
export const SYNC_WEBHOOK_TOPICS = [
    "products/create", "products/update", "products/delete",
    "orders/create", "orders/updated", "orders/cancelled", "orders/paid", "orders/fulfilled",
    "inventory_levels/update",
    "customers/create", "customers/update", "customers/delete",
    "refunds/create",
];
export function entityTypeForTopic(topic) {
    return WEBHOOK_TOPIC_TO_ENTITY[topic.trim().toLowerCase()] ?? null;
}
export function extractEntityId(entityType, payload) {
    const p = payload;
    if (entityType === "inventory") {
        const item = p["inventory_item_id"] ?? p["inventoryItemId"];
        const loc = p["location_id"] ?? p["locationId"];
        if (item !== undefined && item !== null)
            return `${item}:${loc ?? ""}`;
    }
    if (entityType === "refund") {
        const id = p["id"] ?? p["refund_id"] ?? p["order_id"];
        return id === undefined || id === null ? null : String(id);
    }
    const id = p["admin_graphql_api_id"] ?? p["id"] ?? p["gid"];
    return id === undefined || id === null ? null : String(id);
}
/** Build a per-record-serialized queue job body from a verified webhook. */
export function webhookToJobBody(shopId, topic, payload, webhookId, triggeredAt) {
    const entityType = entityTypeForTopic(topic);
    if (!entityType)
        return null;
    const entityId = extractEntityId(entityType, payload);
    if (!entityId)
        return null;
    const body = { source: "webhook", topic, entityType, entityId, webhookId, payload, ...(triggeredAt ? { triggeredAt } : {}) };
    return { shopId, body, serializationKey: `${shopId}:${entityType}:${entityId}` };
}
//# sourceMappingURL=webhook-to-job.js.map
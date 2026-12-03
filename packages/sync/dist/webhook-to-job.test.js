import { describe, expect, it } from "vitest";
import { entityTypeForTopic, extractEntityId, webhookToJobBody, SYNC_WEBHOOK_TOPICS } from "./webhook-to-job.js";
describe("webhook topic → entity (W7)", () => {
    it("maps products/orders/inventory/customers/refunds", () => {
        expect(entityTypeForTopic("products/create")).toBe("product");
        expect(entityTypeForTopic("products/update")).toBe("product");
        expect(entityTypeForTopic("orders/create")).toBe("order");
        expect(entityTypeForTopic("orders/cancelled")).toBe("order");
        expect(entityTypeForTopic("orders/paid")).toBe("order");
        expect(entityTypeForTopic("inventory_levels/update")).toBe("inventory");
        expect(entityTypeForTopic("customers/update")).toBe("customer");
        expect(entityTypeForTopic("refunds/create")).toBe("refund");
        expect(entityTypeForTopic("app/uninstalled")).toBeNull();
        // Shopify enum form
        expect(entityTypeForTopic("ORDERS_CREATE")).toBe("order");
        expect(entityTypeForTopic("INVENTORY_LEVELS_UPDATE")).toBe("inventory");
        expect(entityTypeForTopic("PRODUCTS_UPDATE")).toBe("product");
        expect(entityTypeForTopic("REFUNDS_CREATE")).toBe("refund");
    });
    it("includes required sync topics in registration list", () => {
        for (const t of ["products/create", "orders/create", "inventory_levels/update", "customers/create", "refunds/create"]) {
            expect(SYNC_WEBHOOK_TOPICS).toContain(t);
        }
    });
});
describe("extractEntityId", () => {
    it("product/order/customer id + admin_graphql_api_id", () => {
        expect(extractEntityId("product", { id: 5 })).toBe("5");
        expect(extractEntityId("order", { admin_graphql_api_id: "gid://shopify/Order/9" })).toBe("gid://shopify/Order/9");
        expect(extractEntityId("customer", { id: 3 })).toBe("3");
        expect(extractEntityId("product", {})).toBeNull();
    });
    it("inventory keys by inventory_item_id:location_id", () => {
        expect(extractEntityId("inventory", { inventory_item_id: 7, location_id: 2 })).toBe("7:2");
    });
});
describe("webhookToJobBody → per-record serialization (§9)", () => {
    it("produces shopId:entity:id key + source webhook", () => {
        const job = webhookToJobBody("shop.myshopify.com", "orders/create", { id: 42 }, "wh-1", "2026-12-02T00:00:00Z");
        expect(job).not.toBeNull();
        expect(job.serializationKey).toBe("shop.myshopify.com:order:42");
        expect(job.body.source).toBe("webhook");
        expect(job.body.entityType).toBe("order");
        expect(job.body.entityId).toBe("42");
        expect(job.body.webhookId).toBe("wh-1");
        expect(job.body.triggeredAt).toBe("2026-12-02T00:00:00Z");
    });
    it("returns null for unknown topic or missing id", () => {
        expect(webhookToJobBody("s", "app/uninstalled", {}, "w")).toBeNull();
        expect(webhookToJobBody("s", "orders/create", {}, "w")).toBeNull();
    });
});
//# sourceMappingURL=webhook-to-job.test.js.map
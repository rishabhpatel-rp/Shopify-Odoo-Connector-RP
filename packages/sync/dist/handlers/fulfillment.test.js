import { describe, expect, it } from "vitest";
import { fulfillmentHandler, odooDeliveryToShopifyFulfillment, filterFulfillableFulfillmentOrders, FULFILLABLE_FULFILLMENT_ORDER_STATUSES } from "./fulfillment.js";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";
describe("fulfillmentHandler", () => {
    it("maps Odoo picking to fulfillmentCreateV2 shape", () => {
        const input = odooDeliveryToShopifyFulfillment({ name: "WH/OUT/0001", carrier_tracking_ref: "1Z999" }, DEFAULT_SYNC_SETTINGS.fulfillment, ["gid://shopify/FulfillmentOrder/99"]);
        expect(input.fulfillmentOrderId).toBe("gid://shopify/FulfillmentOrder/99");
        expect(input.trackingInfo?.number).toBe("1Z999");
        expect(input.lineItemsByFulfillmentOrder).toHaveLength(1);
    });
    it("dry-run plans fulfillment without Shopify call", async () => {
        const ctx = mockHandlerContext({ dryRun: true });
        const result = await fulfillmentHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            odooPicking: { name: "WH/OUT/0002" },
        });
        expect(result.writesPlanned[0]?.action).toBe("fulfillmentCreate");
        expect(ctx.shopify.graphql).not.toHaveBeenCalled();
    });
    it("calls Shopify graphql when not dry-run", async () => {
        const ctx = mockHandlerContext({ dryRun: false });
        await fulfillmentHandler.handle(ctx, {
            direction: "odoo_to_shopify",
            odooPicking: { name: "WH/OUT/0003" },
            fulfillmentOrderGids: ["gid://shopify/FulfillmentOrder/1"],
        });
        expect(ctx.shopify.graphql).toHaveBeenCalled();
    });
    it("maps Odoo carrier_tracking_ref + carrier → Shopify trackingInfo", () => {
        const input = odooDeliveryToShopifyFulfillment({ name: "WH/OUT/0004", carrier_tracking_ref: "TRACK-123", carrier_id: [7, "DHL"], state: "done" }, DEFAULT_SYNC_SETTINGS.fulfillment, ["gid://shopify/FulfillmentOrder/5"]);
        expect(input.trackingInfo).toEqual({ number: "TRACK-123", company: "DHL" });
        expect(input.lineItemsByFulfillmentOrder[0]?.fulfillmentOrderId).toBe("gid://shopify/FulfillmentOrder/5");
    });
    it("refuses fake GID: E_MAPPING_FULFILLMENT_ORDER_MISSING when no real fulfillment order", async () => {
        const ctx = mockHandlerContext({ dryRun: false });
        await expect(fulfillmentHandler.handle(ctx, { direction: "odoo_to_shopify", odooPicking: { name: "WH/OUT/0005", state: "done" }, fulfillmentOrderGids: [] })).rejects.toThrow(/E_MAPPING_FULFILLMENT_ORDER_MISSING/);
        expect(ctx.shopify.graphql).not.toHaveBeenCalled();
    });
    it("reads NESTED data.fulfillmentCreate.userErrors (not just top-level)", async () => {
        const ctx = mockHandlerContext({ dryRun: false });
        ctx.shopify.graphql.mockResolvedValue({ data: { fulfillmentCreate: { fulfillment: null, userErrors: [{ message: "nope" }] } }, userErrors: [] });
        const r = await fulfillmentHandler.handle(ctx, { direction: "odoo_to_shopify", odooPicking: { name: "WH/OUT/0006", state: "done" }, fulfillmentOrderGids: ["gid://shopify/FulfillmentOrder/9"] });
        expect(r.ok).toBe(false);
        expect(r.errors?.join(" ")).toContain("nope");
    });
});
describe("filterFulfillableFulfillmentOrders", () => {
    it("keeps only OPEN/IN_PROGRESS with real ids", () => {
        const orders = [
            { id: "a", status: "OPEN" },
            { id: "b", status: "IN_PROGRESS" },
            { id: "c", status: "CLOSED" },
            { id: "d", status: "CANCELLED" },
            { id: "e", status: "ON_HOLD" },
            { id: "f", status: "INCOMPLETE" },
            { id: "g", status: "SCHEDULED" },
            { id: "", status: "OPEN" },
        ];
        expect(filterFulfillableFulfillmentOrders(orders).map((o) => o.id)).toEqual(["a", "b"]);
        expect([...FULFILLABLE_FULFILLMENT_ORDER_STATUSES]).toEqual(["OPEN", "IN_PROGRESS"]);
    });
});
//# sourceMappingURL=fulfillment.test.js.map
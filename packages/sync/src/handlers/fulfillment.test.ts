import { describe, expect, it } from "vitest";
import { fulfillmentHandler, odooDeliveryToShopifyFulfillment } from "./fulfillment.js";
import { DEFAULT_SYNC_SETTINGS } from "../settings.js";
import { mockHandlerContext } from "./test-helpers.js";

describe("fulfillmentHandler", () => {
  it("maps Odoo picking to fulfillmentCreateV2 shape", () => {
    const input = odooDeliveryToShopifyFulfillment(
      { name: "WH/OUT/0001", carrier_tracking_ref: "1Z999" },
      DEFAULT_SYNC_SETTINGS.fulfillment,
      ["gid://shopify/FulfillmentOrder/99"],
    );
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
});
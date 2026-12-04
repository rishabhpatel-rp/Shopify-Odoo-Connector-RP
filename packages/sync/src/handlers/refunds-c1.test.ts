import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { adaptWebhookPayload } from "../webhook-to-payload.js";
import { refundHandler, type RefundSyncPayload } from "./refunds.js";
import { mockHandlerContext } from "./test-helpers.js";

const fixture = JSON.parse(readFileSync(fileURLToPath(new URL("../fixtures/refunds-create.webhook.json", import.meta.url)), "utf8")) as Record<string, unknown>;

describe("Wave C1 refund adapter (B7)", () => {
  it("raw refunds/create → payload.lines populated (no throw)", () => {
    const p = adaptWebhookPayload("refund", fixture) as RefundSyncPayload;
    expect(p.direction).toBe("shopify_to_odoo");
    expect(p.lines.length).toBe(2);
    expect(p.lines[0]!.quantity).toBe(1);
    expect(p.lines[0]!.restock).toBe(true);
    expect(p.lines[1]!.restock).toBe(false);
    expect(p.shopifyOrderGid).toBe("gid://shopify/Order/123");
    expect(p.shopifyRefundGid).toBe("gid://shopify/Refund/9001");
    expect(p.shippingRefund).toBe("3.00");
    expect(p.currencyCode).toBe("USD");
  });

  it("handler no longer throws on Shopify shape; creates credit note", async () => {
    const ctx = mockHandlerContext();
    const p = adaptWebhookPayload("refund", fixture) as RefundSyncPayload;
    const r = await refundHandler.handle(ctx, p);
    expect(r.ok).toBe(true);
    expect(ctx.odoo.create).toHaveBeenCalledWith("account.move", expect.objectContaining({ move_type: "out_refund" }));
  });
});

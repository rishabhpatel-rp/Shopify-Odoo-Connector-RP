import { describe, expect, it, vi } from "vitest";
import { dispatchSyncJobBody } from "./dispatch-sync-job.js";
import type { HandlerContext, HandlerResult } from "./handlers/types.js";
import type { SyncQueueJobBody } from "./job-body.js";

const ctx = { shopId: "s" } as unknown as HandlerContext;
const okResult = (entityType: HandlerResult["entityType"]): HandlerResult => ({ ok: true, entityType, dryRun: false, writesPlanned: [], writesApplied: 1 });

describe("dispatchSyncJobBody (Wave A1)", () => {
  it("manual source invokes handler with body.payload", async () => {
    const run = vi.fn(async () => okResult("order"));
    const body: SyncQueueJobBody = { source: "manual", entityType: "order", entityId: "1", direction: "odoo_to_shopify", payload: { direction: "odoo_to_shopify" } };
    const out = await dispatchSyncJobBody(body, "s", { registry: { run }, contextFactory: async () => ctx });
    expect(out.ok).toBe(true);
    expect(run).toHaveBeenCalledWith("order", ctx, { direction: "odoo_to_shopify" });
  });

  it("schedule source works", async () => {
    const run = vi.fn(async () => okResult("inventory"));
    await dispatchSyncJobBody({ source: "schedule", entityType: "inventory", entityId: "x", direction: "odoo_to_shopify", payload: { a: 1 } }, "s", { registry: { run }, contextFactory: async () => ctx });
    expect(run).toHaveBeenCalled();
  });

  it("webhook source adapts payload via adaptWebhookPayload", async () => {
    const run = vi.fn(async () => okResult("order"));
    await dispatchSyncJobBody(
      { source: "webhook", entityType: "order", entityId: "1", direction: "shopify_to_odoo", topic: "orders/paid", payload: { id: 1, financial_status: "paid", name: "O", total_price: "5", line_items: [] } },
      "s", { registry: { run }, contextFactory: async () => ctx },
    );
    expect(run).toHaveBeenCalledWith("order", ctx, expect.objectContaining({ direction: "shopify_to_odoo", operation: "paid", paid: true }));
  });

  it("metafield + metaobject + b2b entities are reachable (Wave E4/E5)", async () => {
    for (const entityType of ["metafield", "metaobject", "b2b_company"] as const) {
      const run = vi.fn(async () => okResult(entityType));
      await dispatchSyncJobBody({ source: "schedule", entityType, entityId: "x", direction: "odoo_to_shopify", payload: {} }, "s", { registry: { run }, contextFactory: async () => ctx });
      expect(run).toHaveBeenCalledWith(entityType, ctx, {});
    }
  });

  it("unknown entity throws", async () => {
    await expect(dispatchSyncJobBody({ source: "manual", entityType: "nope", entityId: "1", direction: "x", payload: {} }, "s", { registry: { run: async () => okResult("order") }, contextFactory: async () => ctx })).rejects.toThrow(/E_JOB_UNKNOWN_ENTITY/);
  });

  it("handler !ok throws (nack)", async () => {
    const run = vi.fn(async () => ({ ok: false, entityType: "order" as const, dryRun: false, writesPlanned: [], writesApplied: 0, errors: ["x"] }));
    await expect(dispatchSyncJobBody({ source: "manual", entityType: "order", entityId: "1", direction: "x", payload: {} }, "s", { registry: { run }, contextFactory: async () => ctx })).rejects.toThrow(/failed/);
  });
});

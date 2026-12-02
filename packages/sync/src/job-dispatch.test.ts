import { describe, expect, it, vi } from "vitest";
import { InMemoryJobQueue } from "@shopify-odoo/queue";
import { drainQueue } from "@shopify-odoo/queue";
import { dispatchWebhookJob, enqueueWebhookJob } from "./job-dispatch.js";
import type { HandlerContext, HandlerResult } from "./handlers/types.js";
import type { WebhookJobBody } from "./webhook-to-job.js";

const ctx = { shopId: "s", dryRun: false } as unknown as HandlerContext;
const ok = (entityType: HandlerResult["entityType"]): HandlerResult => ({ ok: true, entityType, dryRun: false, writesPlanned: [], writesApplied: 1 });

function body(partial: Partial<WebhookJobBody> = {}): WebhookJobBody {
  return { source: "webhook", topic: "orders/create", entityType: "order", entityId: "1", webhookId: "w", payload: {}, ...partial };
}

describe("dispatchWebhookJob (W0)", () => {
  it("builds ctx + calls handler registry; ok on success", async () => {
    const run = vi.fn(async () => ok("order"));
    const contextFactory = vi.fn(async () => ctx);
    const out = await dispatchWebhookJob(body(), "s", { registry: { run }, contextFactory });
    expect(out.ok).toBe(true);
    expect(out.webhookId).toBe("w");
    expect(contextFactory).toHaveBeenCalledWith("s", "order");
    expect(run).toHaveBeenCalledWith("order", ctx, expect.objectContaining({ direction: "shopify_to_odoo", paid: false }));
  });

  it("throws when handler returns ok=false (→ worker nack/retry)", async () => {
    const run = vi.fn(async () => ({ ok: false, entityType: "order" as const, dryRun: false, writesPlanned: [], writesApplied: 0, errors: ["boom"] }));
    await expect(dispatchWebhookJob(body(), "s", { registry: { run }, contextFactory: async () => ctx })).rejects.toThrow(/boom/);
  });

  it("propagates contextFactory errors", async () => {
    await expect(dispatchWebhookJob(body(), "s", { registry: { run: async () => ok("order") }, contextFactory: async () => { throw new Error("no odoo"); } })).rejects.toThrow("no odoo");
  });
});

describe("enqueueWebhookJob + drainQueue (W0 spine, in-memory queue)", () => {
  it("webhook → queue → worker dispatch → ack", async () => {
    const queue = new InMemoryJobQueue();
    const id = await enqueueWebhookJob(queue, { shopId: "s", topic: "orders/create", payload: { id: 1 }, webhookId: "w1" });
    expect(id).toBeTruthy();
    expect(await queue.size()).toBe(1);

    const run = vi.fn(async () => ok("order"));
    const counts = await drainQueue(queue, async (job) => {
      const b = job.body as unknown as WebhookJobBody;
      await dispatchWebhookJob(b, job.shopId, { registry: { run }, contextFactory: async () => ctx });
    });
    expect(counts).toEqual({ processed: 1, acked: 1, nacked: 0 });
    expect(run).toHaveBeenCalled();
    expect(await queue.size()).toBe(0);
  });

  it("unknown topic not enqueued", async () => {
    const queue = new InMemoryJobQueue();
    expect(await enqueueWebhookJob(queue, { shopId: "s", topic: "app/uninstalled", payload: {}, webhookId: "w" })).toBeNull();
    expect(await queue.size()).toBe(0);
  });

  it("handler failure → nack", async () => {
    const queue = new InMemoryJobQueue();
    await enqueueWebhookJob(queue, { shopId: "s", topic: "orders/create", payload: { id: 1 }, webhookId: "w" });
    const counts = await drainQueue(queue, async () => { throw new Error("x"); }, { maxAttempts: 1 });
    expect(counts.nacked).toBe(1);
  });
});

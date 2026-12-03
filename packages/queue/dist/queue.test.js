import { describe, expect, it, vi } from "vitest";
import { computeBackoffMs } from "./backoff.js";
import { InMemoryJobQueue } from "./in-memory-queue.js";
describe("computeBackoffMs", () => {
    it("exponential backoff capped", () => {
        expect(computeBackoffMs(0, 1_000, 60_000)).toBe(1_000);
        expect(computeBackoffMs(3, 1_000, 60_000)).toBe(8_000);
        expect(computeBackoffMs(10, 1_000, 60_000)).toBe(60_000);
    });
});
describe("InMemoryJobQueue", () => {
    it("enqueue → dequeue → ack", async () => {
        const q = new InMemoryJobQueue();
        const id = await q.enqueue({ shopId: "a.myshopify.com", body: { job: "1" } });
        const job = await q.dequeue();
        expect(job?.id).toBe(id);
        await q.ack(job.id);
        expect(await q.dequeue()).toBeNull();
    });
    it("nack retries then dead-letters after max attempts", async () => {
        const q = new InMemoryJobQueue({ defaultMaxAttempts: 3, baseBackoffMs: 0, maxBackoffMs: 0 });
        await q.enqueue({ shopId: "shop.myshopify.com", body: { x: 1 } });
        const job = await q.dequeue();
        expect(job).not.toBeNull();
        await q.nack(job.id);
        const retry = await q.dequeue();
        expect(retry?.attempts).toBe(1);
        await q.ack(retry.id);
        await q.enqueue({ shopId: "shop.myshopify.com", body: { y: 2 } });
        const j2 = await q.dequeue();
        await q.nack(j2.id, { maxAttempts: 2 });
        const j3 = await q.dequeue();
        await q.nack(j3.id, { maxAttempts: 2 });
        expect((await q.peekDeadLetter()).length).toBe(1);
    });
    it("serializes jobs per shopId", async () => {
        const q = new InMemoryJobQueue();
        await q.enqueue({ shopId: "same.myshopify.com", body: { n: 1 } });
        await q.enqueue({ shopId: "same.myshopify.com", body: { n: 2 } });
        const first = await q.dequeue();
        expect(first?.body).toEqual({ n: 1 });
        expect(await q.dequeue()).toBeNull();
        await q.ack(first.id);
        const second = await q.dequeue();
        expect(second?.body).toEqual({ n: 2 });
    });
    it("rejects empty shopId via core tenancy helper", async () => {
        const q = new InMemoryJobQueue();
        await expect(q.enqueue({ shopId: "  ", body: {} })).rejects.toThrow(/shopId/i);
    });
    it("respects runAfter delay", async () => {
        vi.useFakeTimers();
        const q = new InMemoryJobQueue();
        const future = new Date(Date.now() + 5_000);
        await q.enqueue({ shopId: "d.myshopify.com", body: { delayed: true }, runAfter: future });
        expect(await q.dequeue()).toBeNull();
        vi.advanceTimersByTime(5_000);
        const job = await q.dequeue();
        expect(job?.body).toEqual({ delayed: true });
        vi.useRealTimers();
    });
});
//# sourceMappingURL=queue.test.js.map
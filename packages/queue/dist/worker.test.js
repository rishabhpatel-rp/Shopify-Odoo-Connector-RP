import { describe, expect, it } from "vitest";
import { InMemoryJobQueue, drainQueue } from "./index.js";
describe("drainQueue", () => {
    it("processes, acks", async () => {
        const q = new InMemoryJobQueue();
        await q.enqueue({ shopId: "s", body: { a: 1 } });
        await q.enqueue({ shopId: "s", body: { a: 2 } });
        const seen = [];
        const c = await drainQueue(q, async (j) => { seen.push(j.body); });
        expect(c.processed).toBe(2);
        expect(c.acked).toBe(2);
        expect(seen).toEqual([{ a: 1 }, { a: 2 }]);
    });
    it("nacks on error", async () => {
        const q = new InMemoryJobQueue();
        await q.enqueue({ shopId: "s", body: {} });
        const c = await drainQueue(q, async () => { throw new Error("x"); }, { maxAttempts: 1 });
        expect(c.nacked).toBe(1);
        expect((await q.peekDeadLetter()).length).toBe(1);
    });
});
//# sourceMappingURL=worker.test.js.map
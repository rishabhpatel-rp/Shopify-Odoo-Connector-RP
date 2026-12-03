import { assertShopId } from "@shopify-odoo/core";
import { computeBackoffMs } from "./backoff.js";
function newId() {
    return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
export class InMemoryJobQueue {
    pending = new Map();
    inFlight = new Map();
    deadLetter = [];
    activeSerializationKeys = new Set();
    defaultMaxAttempts;
    baseBackoffMs;
    maxBackoffMs;
    constructor(opts) {
        this.defaultMaxAttempts = opts?.defaultMaxAttempts ?? 5;
        this.baseBackoffMs = opts?.baseBackoffMs ?? 1_000;
        this.maxBackoffMs = opts?.maxBackoffMs ?? 60_000;
    }
    async enqueue(input) {
        const shopId = assertShopId(input.shopId);
        const id = newId();
        const runAfterMs = input.runAfter?.getTime() ?? Date.now();
        const job = {
            id,
            shopId,
            body: input.body,
            attempts: 0,
            runAfterMs,
            serializationKey: input.serializationKey ?? shopId,
        };
        this.pending.set(id, job);
        return id;
    }
    async dequeue() {
        const now = Date.now();
        const ready = [...this.pending.values()]
            .filter((j) => j.runAfterMs <= now)
            .filter((j) => !this.activeSerializationKeys.has(j.serializationKey))
            .sort((a, b) => a.runAfterMs - b.runAfterMs);
        const job = ready[0];
        if (!job)
            return null;
        this.pending.delete(job.id);
        this.inFlight.set(job.id, job);
        this.activeSerializationKeys.add(job.serializationKey);
        return job;
    }
    async ack(id) {
        const job = this.inFlight.get(id);
        if (!job)
            return;
        this.inFlight.delete(id);
        this.activeSerializationKeys.delete(job.serializationKey);
    }
    async nack(id, opts) {
        const job = this.inFlight.get(id);
        if (!job)
            return "dead";
        this.inFlight.delete(id);
        this.activeSerializationKeys.delete(job.serializationKey);
        const maxAttempts = opts?.maxAttempts ?? this.defaultMaxAttempts;
        const nextAttempts = job.attempts + 1;
        const failed = { ...job, attempts: nextAttempts };
        if (nextAttempts >= maxAttempts) {
            this.deadLetter.push(failed);
            return "dead";
        }
        const delay = computeBackoffMs(nextAttempts, this.baseBackoffMs, this.maxBackoffMs);
        failed.runAfterMs = Date.now() + delay;
        this.pending.set(failed.id, failed);
        return "retry";
    }
    async peekDeadLetter() {
        return [...this.deadLetter];
    }
    async size() {
        return this.pending.size + this.inFlight.size;
    }
}
//# sourceMappingURL=in-memory-queue.js.map
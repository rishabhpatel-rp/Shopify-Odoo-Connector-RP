import { assertShopId } from "@shopify-odoo/core";
import { computeBackoffMs } from "./backoff.js";
import type { EnqueueInput, JobQueue, NackOptions, QueueJob, QueueJobBody, QueueOptions } from "./types.js";

function newId(): string {
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export class InMemoryJobQueue<T extends QueueJobBody = QueueJobBody> implements JobQueue<T> {
  private readonly pending = new Map<string, QueueJob<T>>();
  private readonly inFlight = new Map<string, QueueJob<T>>();
  private readonly deadLetter: QueueJob<T>[] = [];
  private readonly activeSerializationKeys = new Set<string>();
  private readonly defaultMaxAttempts: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;

  constructor(opts?: QueueOptions) {
    this.defaultMaxAttempts = opts?.defaultMaxAttempts ?? 5;
    this.baseBackoffMs = opts?.baseBackoffMs ?? 1_000;
    this.maxBackoffMs = opts?.maxBackoffMs ?? 60_000;
  }

  async enqueue(input: EnqueueInput<T>): Promise<string> {
    const shopId = assertShopId(input.shopId);
    const id = newId();
    const runAfterMs = input.runAfter?.getTime() ?? Date.now();
    const job: QueueJob<T> = {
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

  async dequeue(): Promise<QueueJob<T> | null> {
    const now = Date.now();
    const ready = [...this.pending.values()]
      .filter((j) => j.runAfterMs <= now)
      .filter((j) => !this.activeSerializationKeys.has(j.serializationKey))
      .sort((a, b) => a.runAfterMs - b.runAfterMs);

    const job = ready[0];
    if (!job) return null;

    this.pending.delete(job.id);
    this.inFlight.set(job.id, job);
    this.activeSerializationKeys.add(job.serializationKey);
    return job;
  }

  async ack(id: string): Promise<void> {
    const job = this.inFlight.get(id);
    if (!job) return;
    this.inFlight.delete(id);
    this.activeSerializationKeys.delete(job.serializationKey);
  }

  async nack(id: string, opts?: NackOptions): Promise<"retry" | "dead"> {
    const job = this.inFlight.get(id);
    if (!job) return "dead";
    this.inFlight.delete(id);
    this.activeSerializationKeys.delete(job.serializationKey);

    const maxAttempts = opts?.maxAttempts ?? this.defaultMaxAttempts;
    const nextAttempts = job.attempts + 1;
    const failed: QueueJob<T> = { ...job, attempts: nextAttempts };

    if (nextAttempts >= maxAttempts) {
      this.deadLetter.push(failed);
      return "dead";
    }

    const delay = computeBackoffMs(nextAttempts, this.baseBackoffMs, this.maxBackoffMs);
    failed.runAfterMs = Date.now() + delay;
    this.pending.set(failed.id, failed);
    return "retry";
  }

  async peekDeadLetter(): Promise<ReadonlyArray<QueueJob<T>>> {
    return [...this.deadLetter];
  }

  async size(): Promise<number> {
    return this.pending.size + this.inFlight.size;
  }
}
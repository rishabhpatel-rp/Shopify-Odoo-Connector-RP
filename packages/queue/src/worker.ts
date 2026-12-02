import type { JobQueue, QueueJob, QueueJobBody } from "./types.js";

export interface WorkerOptions {
  /** idle poll delay when no job */
  idleMs?: number;
  /** max attempts passthrough to nack */
  maxAttempts?: number;
  /** stop flag */
  signal?: AbortSignal;
  /** observability */
  onEvent?: (e: WorkerEvent) => void;
}

export type WorkerEvent =
  | { type: "job"; job: QueueJob }
  | { type: "ack"; id: string }
  | { type: "nack"; id: string; result: "retry" | "dead"; error?: string }
  | { type: "idle" }
  | { type: "error"; error: string };

export type JobHandler<T extends QueueJobBody> = (job: QueueJob<T>) => Promise<void>;

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * W0: worker that drains a JobQueue serially per serializationKey (queue guarantees),
 * calls `handler`, acks on success, nacks (retry→backoff, dead→dead-letter) on error.
 * Per-record serialization is provided by the queue's serializationKey locks.
 */
export async function runWorker<T extends QueueJobBody>(
  queue: JobQueue<T>,
  handler: JobHandler<T>,
  opts: WorkerOptions = {},
): Promise<void> {
  const idleMs = opts.idleMs ?? 250;
  const maxAttempts = opts.maxAttempts ?? 5;

  for (;;) {
    if (opts.signal?.aborted) return;
    let job: QueueJob<T> | null = null;
    try {
      job = await queue.dequeue();
    } catch (err) {
      opts.onEvent?.({ type: "error", error: err instanceof Error ? err.message : String(err) });
      await sleep(idleMs);
      continue;
    }

    if (!job) {
      opts.onEvent?.({ type: "idle" });
      await sleep(idleMs);
      continue;
    }

    opts.onEvent?.({ type: "job", job });
    try {
      await handler(job);
      await queue.ack(job.id);
      opts.onEvent?.({ type: "ack", id: job.id });
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err);
      const result = await queue.nack(job.id, { error, maxAttempts });
      opts.onEvent?.({ type: "nack", id: job.id, result, error });
    }
  }
}

/** Process currently-queued jobs once (drain); returns counts. Useful for tests + scheduled runs. */
export async function drainQueue<T extends QueueJobBody>(
  queue: JobQueue<T>,
  handler: JobHandler<T>,
  opts: { maxJobs?: number; maxAttempts?: number } = {},
): Promise<{ processed: number; acked: number; nacked: number }> {
  const maxJobs = opts.maxJobs ?? 10_000;
  const maxAttempts = opts.maxAttempts ?? 5;
  let processed = 0, acked = 0, nacked = 0;
  while (processed < maxJobs) {
    const job = await queue.dequeue();
    if (!job) break;
    processed++;
    try { await handler(job); await queue.ack(job.id); acked++; }
    catch (err) { await queue.nack(job.id, { error: err instanceof Error ? err.message : String(err), maxAttempts }); nacked++; }
  }
  return { processed, acked, nacked };
}

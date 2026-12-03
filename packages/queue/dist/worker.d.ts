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
export type WorkerEvent = {
    type: "job";
    job: QueueJob;
} | {
    type: "ack";
    id: string;
} | {
    type: "nack";
    id: string;
    result: "retry" | "dead";
    error?: string;
} | {
    type: "idle";
} | {
    type: "error";
    error: string;
};
export type JobHandler<T extends QueueJobBody> = (job: QueueJob<T>) => Promise<void>;
/**
 * W0: worker that drains a JobQueue serially per serializationKey (queue guarantees),
 * calls `handler`, acks on success, nacks (retry→backoff, dead→dead-letter) on error.
 * Per-record serialization is provided by the queue's serializationKey locks.
 */
export declare function runWorker<T extends QueueJobBody>(queue: JobQueue<T>, handler: JobHandler<T>, opts?: WorkerOptions): Promise<void>;
/** Process currently-queued jobs once (drain); returns counts. Useful for tests + scheduled runs. */
export declare function drainQueue<T extends QueueJobBody>(queue: JobQueue<T>, handler: JobHandler<T>, opts?: {
    maxJobs?: number;
    maxAttempts?: number;
}): Promise<{
    processed: number;
    acked: number;
    nacked: number;
}>;
//# sourceMappingURL=worker.d.ts.map
import type { EnqueueInput, JobQueue, NackOptions, QueueJob, QueueJobBody, QueueOptions } from "./types.js";
export declare class InMemoryJobQueue<T extends QueueJobBody = QueueJobBody> implements JobQueue<T> {
    private readonly pending;
    private readonly inFlight;
    private readonly deadLetter;
    private readonly activeSerializationKeys;
    private readonly defaultMaxAttempts;
    private readonly baseBackoffMs;
    private readonly maxBackoffMs;
    constructor(opts?: QueueOptions);
    enqueue(input: EnqueueInput<T>): Promise<string>;
    dequeue(): Promise<QueueJob<T> | null>;
    ack(id: string): Promise<void>;
    nack(id: string, opts?: NackOptions): Promise<"retry" | "dead">;
    peekDeadLetter(): Promise<ReadonlyArray<QueueJob<T>>>;
    size(): Promise<number>;
}
//# sourceMappingURL=in-memory-queue.d.ts.map
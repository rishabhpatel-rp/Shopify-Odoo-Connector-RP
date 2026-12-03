export type QueueJobBody = Record<string, unknown>;
export interface QueueJob<T extends QueueJobBody = QueueJobBody> {
    id: string;
    shopId: string;
    body: T;
    attempts: number;
    runAfterMs: number;
    /** Per-tenant serialization; defaults to shopId when omitted at enqueue. */
    serializationKey: string;
}
export interface EnqueueInput<T extends QueueJobBody = QueueJobBody> {
    shopId: string;
    body: T;
    runAfter?: Date;
    serializationKey?: string;
}
export type NackResult = "retry" | "dead";
export interface JobQueue<T extends QueueJobBody = QueueJobBody> {
    enqueue(input: EnqueueInput<T>): Promise<string>;
    dequeue(): Promise<QueueJob<T> | null>;
    ack(id: string): Promise<void>;
    nack(id: string, opts?: NackOptions): Promise<NackResult>;
    peekDeadLetter(): Promise<ReadonlyArray<QueueJob<T>>>;
    size(): Promise<number>;
}
export interface NackOptions {
    error?: string;
    maxAttempts?: number;
}
export interface QueueOptions {
    defaultMaxAttempts?: number;
    baseBackoffMs?: number;
    maxBackoffMs?: number;
}
//# sourceMappingURL=types.d.ts.map
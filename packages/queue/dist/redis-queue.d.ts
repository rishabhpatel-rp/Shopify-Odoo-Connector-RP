import type { EnqueueInput, JobQueue, NackOptions, QueueJob, QueueJobBody, QueueOptions } from "./types.js";
type RedisClient = {
    lpush(key: string, value: string): Promise<number>;
    rpop(key: string): Promise<string | null>;
    zadd(key: string, score: number, member: string): Promise<number>;
    zrangebyscore(key: string, min: number | string, max: number | string): Promise<string[]>;
    zrem(key: string, member: string): Promise<number>;
    set(key: string, value: string, mode: "PX", ttl: number, flag: "NX"): Promise<string | null>;
    del(key: string): Promise<number>;
    hset(key: string, field: string, value: string): Promise<number>;
    hget(key: string, field: string): Promise<string | null>;
    hdel(key: string, field: string): Promise<number>;
    lrange(key: string, start: number, stop: number): Promise<string[]>;
    llen(key: string): Promise<number>;
};
export declare class RedisJobQueue<T extends QueueJobBody = QueueJobBody> implements JobQueue<T> {
    private readonly redis;
    private readonly defaultMaxAttempts;
    private readonly baseBackoffMs;
    private readonly maxBackoffMs;
    private readonly lockTtlMs;
    constructor(redis: RedisClient, opts?: QueueOptions);
    private lockKey;
    private promoteDelayed;
    enqueue(input: EnqueueInput<T>): Promise<string>;
    dequeue(): Promise<QueueJob<T> | null>;
    ack(id: string): Promise<void>;
    nack(id: string, opts?: NackOptions): Promise<"retry" | "dead">;
    peekDeadLetter(): Promise<ReadonlyArray<QueueJob<T>>>;
    size(): Promise<number>;
}
export declare function connectRedisQueue<T extends QueueJobBody = QueueJobBody>(redisUrl: string, opts?: QueueOptions): Promise<JobQueue<T>>;
export {};
//# sourceMappingURL=redis-queue.d.ts.map
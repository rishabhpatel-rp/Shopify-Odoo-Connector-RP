import type { JobQueue, QueueJobBody, QueueOptions } from "./types.js";
export type QueueBackend = "memory" | "redis";
export interface CreateQueueOptions extends QueueOptions {
    backend?: QueueBackend;
    redisUrl?: string;
}
/** In-memory by default; uses Redis when `redisUrl` or `REDIS_URL` is set and backend is redis/auto. */
export declare function createJobQueue<T extends QueueJobBody = QueueJobBody>(opts?: CreateQueueOptions): Promise<JobQueue<T>>;
//# sourceMappingURL=create-queue.d.ts.map
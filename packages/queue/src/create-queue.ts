import { InMemoryJobQueue } from "./in-memory-queue.js";
import { connectRedisQueue } from "./redis-queue.js";
import type { JobQueue, QueueJobBody, QueueOptions } from "./types.js";

export type QueueBackend = "memory" | "redis";

export interface CreateQueueOptions extends QueueOptions {
  backend?: QueueBackend;
  redisUrl?: string;
}

/** In-memory by default; uses Redis when `redisUrl` or `REDIS_URL` is set and backend is redis/auto. */
export async function createJobQueue<T extends QueueJobBody = QueueJobBody>(
  opts?: CreateQueueOptions,
): Promise<JobQueue<T>> {
  const redisUrl = opts?.redisUrl ?? process.env["REDIS_URL"];
  const backend = opts?.backend ?? (redisUrl ? "redis" : "memory");

  if (backend === "redis") {
    if (!redisUrl) {
      throw new Error("REDIS_URL required for redis queue backend");
    }
    return connectRedisQueue<T>(redisUrl, opts);
  }

  return new InMemoryJobQueue<T>(opts);
}
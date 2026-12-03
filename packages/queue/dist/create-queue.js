import { InMemoryJobQueue } from "./in-memory-queue.js";
import { connectRedisQueue } from "./redis-queue.js";
/** In-memory by default; uses Redis when `redisUrl` or `REDIS_URL` is set and backend is redis/auto. */
export async function createJobQueue(opts) {
    const redisUrl = opts?.redisUrl ?? process.env["REDIS_URL"];
    const backend = opts?.backend ?? (redisUrl ? "redis" : "memory");
    if (backend === "redis") {
        if (!redisUrl) {
            throw new Error("REDIS_URL required for redis queue backend");
        }
        return connectRedisQueue(redisUrl, opts);
    }
    return new InMemoryJobQueue(opts);
}
//# sourceMappingURL=create-queue.js.map
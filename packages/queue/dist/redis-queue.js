import { Redis } from "ioredis";
import { assertShopId } from "@shopify-odoo/core";
import { computeBackoffMs } from "./backoff.js";
function parseJob(raw) {
    return JSON.parse(raw);
}
function serializeJob(job) {
    return JSON.stringify(job);
}
function newId() {
    return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}
const KEY_READY = "soc:queue:ready";
const KEY_DELAYED = "soc:queue:delayed";
const KEY_DEAD = "soc:queue:dead";
const KEY_INFLIGHT = "soc:queue:inflight";
const KEY_LOCK_PREFIX = "soc:queue:lock:";
export class RedisJobQueue {
    redis;
    defaultMaxAttempts;
    baseBackoffMs;
    maxBackoffMs;
    lockTtlMs = 120_000;
    constructor(redis, opts) {
        this.redis = redis;
        this.defaultMaxAttempts = opts?.defaultMaxAttempts ?? 5;
        this.baseBackoffMs = opts?.baseBackoffMs ?? 1_000;
        this.maxBackoffMs = opts?.maxBackoffMs ?? 60_000;
    }
    lockKey(serializationKey) {
        return `${KEY_LOCK_PREFIX}${serializationKey}`;
    }
    async promoteDelayed(now) {
        const due = await this.redis.zrangebyscore(KEY_DELAYED, 0, now);
        for (const raw of due) {
            await this.redis.zrem(KEY_DELAYED, raw);
            await this.redis.lpush(KEY_READY, raw);
        }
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
        const raw = serializeJob(job);
        const now = Date.now();
        if (runAfterMs > now) {
            await this.redis.zadd(KEY_DELAYED, runAfterMs, raw);
        }
        else {
            await this.redis.lpush(KEY_READY, raw);
        }
        return id;
    }
    async dequeue() {
        const now = Date.now();
        await this.promoteDelayed(now);
        for (let i = 0; i < 32; i++) {
            const raw = await this.redis.rpop(KEY_READY);
            if (!raw)
                return null;
            const job = parseJob(raw);
            const lock = await this.redis.set(this.lockKey(job.serializationKey), job.id, "PX", this.lockTtlMs, "NX");
            if (lock === "OK") {
                await this.redis.hset(KEY_INFLIGHT, job.id, raw);
                return job;
            }
            await this.redis.lpush(KEY_READY, raw);
        }
        return null;
    }
    async ack(id) {
        const raw = await this.redis.hget(KEY_INFLIGHT, id);
        if (!raw)
            return;
        const job = parseJob(raw);
        await this.redis.hdel(KEY_INFLIGHT, id);
        await this.redis.del(this.lockKey(job.serializationKey));
    }
    async nack(id, opts) {
        const raw = await this.redis.hget(KEY_INFLIGHT, id);
        if (!raw)
            return "dead";
        const job = parseJob(raw);
        await this.redis.hdel(KEY_INFLIGHT, id);
        await this.redis.del(this.lockKey(job.serializationKey));
        const maxAttempts = opts?.maxAttempts ?? this.defaultMaxAttempts;
        const nextAttempts = job.attempts + 1;
        const failed = { ...job, attempts: nextAttempts };
        if (nextAttempts >= maxAttempts) {
            await this.redis.lpush(KEY_DEAD, serializeJob(failed));
            return "dead";
        }
        const delay = computeBackoffMs(nextAttempts, this.baseBackoffMs, this.maxBackoffMs);
        failed.runAfterMs = Date.now() + delay;
        const payload = serializeJob(failed);
        await this.redis.zadd(KEY_DELAYED, failed.runAfterMs, payload);
        return "retry";
    }
    async peekDeadLetter() {
        const rows = await this.redis.lrange(KEY_DEAD, 0, -1);
        return rows.map((r) => parseJob(r));
    }
    async size() {
        const ready = await this.redis.llen(KEY_READY);
        return ready;
    }
}
export async function connectRedisQueue(redisUrl, opts) {
    const client = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
    await client.connect();
    const adapter = {
        lpush: (key, value) => client.lpush(key, value),
        rpop: (key) => client.rpop(key),
        zadd: (key, score, member) => client.zadd(key, score, member),
        zrangebyscore: (key, min, max) => client.zrangebyscore(key, min, max),
        zrem: (key, member) => client.zrem(key, member),
        set: (key, value, mode, ttl, flag) => client.set(key, value, mode, ttl, flag),
        del: (key) => client.del(key),
        hset: (key, field, value) => client.hset(key, field, value),
        hget: (key, field) => client.hget(key, field),
        hdel: (key, field) => client.hdel(key, field),
        lrange: (key, start, stop) => client.lrange(key, start, stop),
        llen: (key) => client.llen(key),
    };
    return new RedisJobQueue(adapter, opts);
}
//# sourceMappingURL=redis-queue.js.map
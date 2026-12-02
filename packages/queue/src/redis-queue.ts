import { Redis } from "ioredis";
import { assertShopId } from "@shopify-odoo/core";
import { computeBackoffMs } from "./backoff.js";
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

function parseJob<T extends QueueJobBody>(raw: string): QueueJob<T> {
  return JSON.parse(raw) as QueueJob<T>;
}

function serializeJob<T extends QueueJobBody>(job: QueueJob<T>): string {
  return JSON.stringify(job);
}

function newId(): string {
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

const KEY_READY = "soc:queue:ready";
const KEY_DELAYED = "soc:queue:delayed";
const KEY_DEAD = "soc:queue:dead";
const KEY_INFLIGHT = "soc:queue:inflight";
const KEY_LOCK_PREFIX = "soc:queue:lock:";

export class RedisJobQueue<T extends QueueJobBody = QueueJobBody> implements JobQueue<T> {
  private readonly redis: RedisClient;
  private readonly defaultMaxAttempts: number;
  private readonly baseBackoffMs: number;
  private readonly maxBackoffMs: number;
  private readonly lockTtlMs = 120_000;

  constructor(redis: RedisClient, opts?: QueueOptions) {
    this.redis = redis;
    this.defaultMaxAttempts = opts?.defaultMaxAttempts ?? 5;
    this.baseBackoffMs = opts?.baseBackoffMs ?? 1_000;
    this.maxBackoffMs = opts?.maxBackoffMs ?? 60_000;
  }

  private lockKey(serializationKey: string): string {
    return `${KEY_LOCK_PREFIX}${serializationKey}`;
  }

  private async promoteDelayed(now: number): Promise<void> {
    const due = await this.redis.zrangebyscore(KEY_DELAYED, 0, now);
    for (const raw of due) {
      await this.redis.zrem(KEY_DELAYED, raw);
      await this.redis.lpush(KEY_READY, raw);
    }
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
    const raw = serializeJob(job);
    const now = Date.now();
    if (runAfterMs > now) {
      await this.redis.zadd(KEY_DELAYED, runAfterMs, raw);
    } else {
      await this.redis.lpush(KEY_READY, raw);
    }
    return id;
  }

  async dequeue(): Promise<QueueJob<T> | null> {
    const now = Date.now();
    await this.promoteDelayed(now);

    for (let i = 0; i < 32; i++) {
      const raw = await this.redis.rpop(KEY_READY);
      if (!raw) return null;
      const job = parseJob<T>(raw);
      const lock = await this.redis.set(this.lockKey(job.serializationKey), job.id, "PX", this.lockTtlMs, "NX");
      if (lock === "OK") {
        await this.redis.hset(KEY_INFLIGHT, job.id, raw);
        return job;
      }
      await this.redis.lpush(KEY_READY, raw);
    }
    return null;
  }

  async ack(id: string): Promise<void> {
    const raw = await this.redis.hget(KEY_INFLIGHT, id);
    if (!raw) return;
    const job = parseJob<T>(raw);
    await this.redis.hdel(KEY_INFLIGHT, id);
    await this.redis.del(this.lockKey(job.serializationKey));
  }

  async nack(id: string, opts?: NackOptions): Promise<"retry" | "dead"> {
    const raw = await this.redis.hget(KEY_INFLIGHT, id);
    if (!raw) return "dead";
    const job = parseJob<T>(raw);
    await this.redis.hdel(KEY_INFLIGHT, id);
    await this.redis.del(this.lockKey(job.serializationKey));

    const maxAttempts = opts?.maxAttempts ?? this.defaultMaxAttempts;
    const nextAttempts = job.attempts + 1;
    const failed: QueueJob<T> = { ...job, attempts: nextAttempts };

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

  async peekDeadLetter(): Promise<ReadonlyArray<QueueJob<T>>> {
    const rows = await this.redis.lrange(KEY_DEAD, 0, -1);
    return rows.map((r) => parseJob<T>(r));
  }

  async size(): Promise<number> {
    const ready = await this.redis.llen(KEY_READY);
    return ready;
  }
}

export async function connectRedisQueue<T extends QueueJobBody = QueueJobBody>(
  redisUrl: string,
  opts?: QueueOptions,
): Promise<JobQueue<T>> {
  const client = new Redis(redisUrl, { maxRetriesPerRequest: 1, lazyConnect: true });
  await client.connect();

  const adapter: RedisClient = {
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

  return new RedisJobQueue<T>(adapter, opts);
}
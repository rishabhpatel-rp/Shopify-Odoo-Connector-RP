import { OdooError } from "./types.js";

export type OdooErrorClass = "transient" | "lock" | "permanent" | "auth" | "unknown";

/** §22.11 Odoo cron / row-lock interference: short-jitter retry separate from standard backoff. */
const LOCK_RE = /LockNotAvailable|deadlock|could not obtain lock|lock timeout|serialization failure/i;

/** Classify an Odoo failure for retry policy. */
export function classifyOdooError(err: unknown): OdooErrorClass {
  if (err instanceof OdooError) {
    if (err.code === "E_ODOO_AUTH") return "auth";
    if (err.code === "E_ODOO_SSRF_BLOCKED") return "permanent"; // SSRF is a config error; never retry
    if (err.code === "E_ODOO_LOCK") return "lock";
    if (LOCK_RE.test(err.message) || LOCK_RE.test(String(err.cause ?? ""))) return "lock";
    if (err.code === "E_ODOO_TIMEOUT" || err.code === "E_ODOO_UNREACHABLE") return "transient";
    if (err.code === "E_ODOO_SERVER") return "transient";
    if (err.code === "E_ODOO_HTTP") return typeof err.httpStatus === "number" && err.httpStatus >= 500 ? "transient" : "permanent";
    if (err.code === "E_ODOO_RPC" || err.code === "E_ODOO_XMLRPC_FAULT") return "permanent";
    return "unknown";
  }
  const msg = err instanceof Error ? err.message : String(err);
  if (LOCK_RE.test(msg)) return "lock";
  if (/ETIMEDOUT|ECONNRESET|ECONNREFUSED|EAI_AGAIN|network|timeout/i.test(msg)) return "transient";
  return "unknown";
}

/** Transient = safe to retry with backoff; lock = short-jitter retry. */
export function isRetryable(err: unknown): boolean {
  const c = classifyOdooError(err);
  return c === "transient" || c === "lock" || c === "unknown";
}

export interface RetryOptions {
  /** standard attempts for transient; default 5 */
  maxAttempts?: number;
  /** lock-contention attempts; default 5 (§22.11) */
  maxLockAttempts?: number;
  /** base backoff ms; default 250 */
  baseMs?: number;
  /** cap backoff ms; default 10_000 */
  maxMs?: number;
  /** injected sleep for tests */
  sleep?: (ms: number) => Promise<void>;
  /** injected RNG for tests (0..1) */
  random?: () => number;
  /** observability hook (redacted message only) */
  onRetry?: (info: { attempt: number; class: OdooErrorClass; delayMs: number; message: string }) => void;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** Exponential backoff + jitter. Lock contention uses short jitter 1–3s (§22.11). */
export function backoffMs(attempt: number, cls: OdooErrorClass, opts: Required<Pick<RetryOptions, "baseMs" | "maxMs">> & { random: () => number }): number {
  if (cls === "lock") {
    // 1–3 s jitter, not exponential (§22.11)
    return 1000 + Math.floor(opts.random() * 2000);
  }
  const exp = Math.min(opts.maxMs, opts.baseMs * 2 ** (attempt - 1));
  const jitter = exp * 0.25 * opts.random();
  return Math.round(exp + jitter);
}

export async function withRetry<T>(fn: (attempt: number) => Promise<T>, options: RetryOptions = {}): Promise<T> {
  const maxAttempts = options.maxAttempts ?? 5;
  const maxLockAttempts = options.maxLockAttempts ?? 5;
  const baseMs = options.baseMs ?? 250;
  const maxMs = options.maxMs ?? 10_000;
  const sleep = options.sleep ?? defaultSleep;
  const random = options.random ?? Math.random;

  let attempt = 0;
  let lockAttempts = 0;
  for (;;) {
    attempt++;
    try {
      return await fn(attempt);
    } catch (err) {
      const cls = classifyOdooError(err);
      const message = err instanceof Error ? err.message : String(err);
      const lockHit = cls === "lock";
      const limit = lockHit ? maxLockAttempts : maxAttempts;
      const used = lockHit ? ++lockAttempts : attempt;
      if (!isRetryable(err) || used >= limit) throw err;
      const delayMs = backoffMs(attempt, cls, { baseMs, maxMs, random });
      options.onRetry?.({ attempt, class: cls, delayMs, message });
      await sleep(delayMs);
    }
  }
}

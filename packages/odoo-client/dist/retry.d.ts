export type OdooErrorClass = "transient" | "lock" | "permanent" | "auth" | "unknown";
/** Classify an Odoo failure for retry policy. */
export declare function classifyOdooError(err: unknown): OdooErrorClass;
/** Transient = safe to retry with backoff; lock = short-jitter retry. */
export declare function isRetryable(err: unknown): boolean;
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
    onRetry?: (info: {
        attempt: number;
        class: OdooErrorClass;
        delayMs: number;
        message: string;
    }) => void;
}
/** Exponential backoff + jitter. Lock contention uses short jitter 1–3s (§22.11). */
export declare function backoffMs(attempt: number, cls: OdooErrorClass, opts: Required<Pick<RetryOptions, "baseMs" | "maxMs">> & {
    random: () => number;
}): number;
export declare function withRetry<T>(fn: (attempt: number) => Promise<T>, options?: RetryOptions): Promise<T>;
//# sourceMappingURL=retry.d.ts.map
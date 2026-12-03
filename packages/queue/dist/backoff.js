export function computeBackoffMs(attempt, baseMs, maxMs) {
    const exp = Math.min(attempt, 16);
    const raw = baseMs * 2 ** exp;
    return Math.min(maxMs, raw);
}
//# sourceMappingURL=backoff.js.map
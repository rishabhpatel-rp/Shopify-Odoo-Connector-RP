export function computeBackoffMs(attempt: number, baseMs: number, maxMs: number): number {
  const exp = Math.min(attempt, 16);
  const raw = baseMs * 2 ** exp;
  return Math.min(maxMs, raw);
}
/**
 * Sync schedule enforcement. `SyncSetting.schedule` values:
 * realtime | 15min | 1h | 6h | daily | manual. Unknown → realtime.
 */
export type SyncSchedule = "realtime" | "15min" | "1h" | "6h" | "daily" | "manual";

export const SCHEDULE_INTERVAL_MS: Record<Exclude<SyncSchedule, "realtime" | "manual">, number> = {
  "15min": 15 * 60 * 1000,
  "1h": 60 * 60 * 1000,
  "6h": 6 * 60 * 60 * 1000,
  daily: 24 * 60 * 60 * 1000,
};

export function normalizeSchedule(raw: string | null | undefined): SyncSchedule {
  switch ((raw ?? "").trim().toLowerCase()) {
    case "15min":
    case "15m":
    case "15":
      return "15min";
    case "1h":
    case "hourly":
    case "60min":
      return "1h";
    case "6h":
      return "6h";
    case "daily":
    case "1d":
    case "24h":
      return "daily";
    case "manual":
      return "manual";
    case "realtime":
    case "real-time":
    case "":
      return "realtime";
    default:
      return "realtime";
  }
}

/** Interval in ms for periodic schedules; null for realtime/manual. */
export function scheduleIntervalMs(schedule: SyncSchedule): number | null {
  if (schedule === "realtime" || schedule === "manual") return null;
  return SCHEDULE_INTERVAL_MS[schedule];
}

/**
 * Is a periodic schedule due? `lastRunIso` = last enqueued/run time for this shop+entity.
 * No last run → due. realtime/manual → not driven by scheduler (false).
 */
export function isScheduleDue(schedule: SyncSchedule, lastRunIso: string | null | undefined, now: Date = new Date()): boolean {
  const interval = scheduleIntervalMs(schedule);
  if (interval === null) return false;
  if (!lastRunIso) return true;
  const last = Date.parse(lastRunIso);
  if (Number.isNaN(last)) return true;
  return now.getTime() - last >= interval;
}

/** Should a job with this source be processed given the configured schedule + enabled flag? */
export function shouldProcessSource(opts: { enabled: boolean; schedule: SyncSchedule; source: string }): boolean {
  if (opts.source === "manual") return true; // manual always allowed
  if (!opts.enabled) return false;
  if (opts.schedule === "manual") return false; // manual-only: suppress automatic sources
  return true;
}

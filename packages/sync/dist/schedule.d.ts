/**
 * Sync schedule enforcement. `SyncSetting.schedule` values:
 * realtime | 15min | 1h | 6h | daily | manual. Unknown → realtime.
 */
export type SyncSchedule = "realtime" | "15min" | "1h" | "6h" | "daily" | "manual";
export declare const SCHEDULE_INTERVAL_MS: Record<Exclude<SyncSchedule, "realtime" | "manual">, number>;
export declare function normalizeSchedule(raw: string | null | undefined): SyncSchedule;
/** Interval in ms for periodic schedules; null for realtime/manual. */
export declare function scheduleIntervalMs(schedule: SyncSchedule): number | null;
/**
 * Is a periodic schedule due? `lastRunIso` = last enqueued/run time for this shop+entity.
 * No last run → due. realtime/manual → not driven by scheduler (false).
 */
export declare function isScheduleDue(schedule: SyncSchedule, lastRunIso: string | null | undefined, now?: Date): boolean;
/** Should a job with this source be processed given the configured schedule + enabled flag? */
export declare function shouldProcessSource(opts: {
    enabled: boolean;
    schedule: SyncSchedule;
    source: string;
}): boolean;
//# sourceMappingURL=schedule.d.ts.map
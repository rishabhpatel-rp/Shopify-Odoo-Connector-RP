/** Catalog codes: docs/ERROR_CODES.md (E_JOB_*, E_TENANT_*, E_UNKNOWN). */
export type SyncErrorCode = "E_JOB_TRANSIENT" | "E_JOB_PERMANENT" | "E_JOB_DEAD" | "E_JOB_SKIP" | "E_TENANT_ISOLATION" | "E_UNKNOWN";
export declare class SyncError extends Error {
    readonly code: SyncErrorCode;
    readonly cause?: unknown;
    constructor(code: SyncErrorCode, message: string, opts?: {
        cause?: unknown;
    });
}
//# sourceMappingURL=sync-error.d.ts.map
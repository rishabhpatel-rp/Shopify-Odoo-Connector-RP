import type { JobRunResult, JobHashHandler, SyncJobRecord, SyncPersistence, SyncTransports, WriteSpy } from "./sync-types.js";
export interface JobRunnerOptions {
    dryRun?: boolean;
    writeSpy?: WriteSpy;
    lastWrittenBy?: string;
}
export declare class JobRunner {
    private readonly persistence;
    private readonly transports;
    private readonly handler;
    private readonly options;
    constructor(persistence: SyncPersistence, transports: SyncTransports, handler: JobHashHandler, options?: JobRunnerOptions);
    run(job: SyncJobRecord): Promise<JobRunResult>;
}
//# sourceMappingURL=job-runner.d.ts.map
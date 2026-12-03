export class SyncError extends Error {
    code;
    cause;
    constructor(code, message, opts) {
        super(message);
        this.name = "SyncError";
        this.code = code;
        if (opts?.cause !== undefined)
            this.cause = opts.cause;
    }
}
//# sourceMappingURL=sync-error.js.map
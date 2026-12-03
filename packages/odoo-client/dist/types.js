export class OdooError extends Error {
    code;
    httpStatus;
    cause;
    constructor(code, message, opts) {
        super(message);
        this.name = "OdooError";
        this.code = code;
        this.httpStatus = opts?.httpStatus ?? null;
        if (opts?.cause !== undefined)
            this.cause = opts.cause;
    }
}
//# sourceMappingURL=types.js.map
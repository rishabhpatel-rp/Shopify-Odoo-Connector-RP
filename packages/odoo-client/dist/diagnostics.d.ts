export interface OdooDiagnostic {
    code: string;
    category: string;
    userMessage: string;
    fix: string;
    retryable: boolean;
}
/** Map any Odoo failure to a readable, actionable diagnostic (docs/ERROR_CODES.md). */
export declare function diagnoseOdooError(err: unknown): OdooDiagnostic;
//# sourceMappingURL=diagnostics.d.ts.map
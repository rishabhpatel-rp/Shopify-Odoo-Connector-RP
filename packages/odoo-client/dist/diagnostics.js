import { OdooError } from "./types.js";
/** Map any Odoo failure to a readable, actionable diagnostic (docs/ERROR_CODES.md). */
export function diagnoseOdooError(err) {
    const raw = err instanceof Error ? err.message : String(err);
    const code = err instanceof OdooError ? err.code : inferCode(raw);
    switch (code) {
        case "E_ODOO_AUTH":
            return { code, category: "connection", userMessage: "Odoo credentials rejected.", fix: "Re-enter API key; check db/username; on Odoo Online external API needs a Custom plan; rotate key.", retryable: false };
        case "E_ODOO_API_BLOCKED":
            return { code, category: "connection", userMessage: "Odoo Online API access requires the Custom plan.", fix: "Upgrade Odoo Online plan or use self-hosted/Odoo.sh.", retryable: false };
        case "E_ODOO_WRONG_DB":
            return { code, category: "connection", userMessage: "Odoo database not found.", fix: "Correct the database name.", retryable: false };
        case "E_ODOO_UNREACHABLE":
            return { code, category: "connection", userMessage: "Can't reach Odoo. Check URL.", fix: "Check URL/hosting/firewall; SSRF-safe retry.", retryable: true };
        case "E_ODOO_TIMEOUT":
            return { code, category: "connection", userMessage: "Odoo timed out.", fix: "Retry with backoff; check Odoo load.", retryable: true };
        case "E_ODOO_SERVER":
            return { code, category: "odoo", userMessage: "Odoo server error.", fix: "Retry; classify LockNotAvailable/deadlock transient (§22.11); check Odoo logs.", retryable: true };
        case "E_ODOO_LOCK":
            return { code, category: "sync", userMessage: "Odoo busy.", fix: "Short-jitter retry ≤5; avoid concurrent cron writes.", retryable: true };
        case "E_ODOO_RPC":
            return { code, category: "odoo", userMessage: "Odoo RPC error.", fix: "Inspect detail; verify execute_kw args.", retryable: false };
        case "E_ODOO_XMLRPC_FAULT":
            return { code, category: "odoo", userMessage: "Odoo XML-RPC fault.", fix: "Map fault code.", retryable: false };
        case "E_ODOO_HTTP":
            return { code, category: "odoo", userMessage: "Odoo HTTP error.", fix: "Check status.", retryable: false };
        case "E_ODOO_RIGHTS":
            return { code, category: "capability", userMessage: "Odoo user lacks rights.", fix: "Grant access group.", retryable: false };
        case "E_ODOO_MODULE_MISSING":
            return { code, category: "capability", userMessage: "Required Odoo module not installed.", fix: "Install module / disable feature.", retryable: false };
        case "E_ODOO_EDITION":
            return { code, category: "capability", userMessage: "Feature requires Odoo Enterprise.", fix: "Use Enterprise or disable feature.", retryable: false };
        case "E_ODOO_CONFIG":
            return { code, category: "connection", userMessage: "Incomplete Odoo connection.", fix: "Complete /connection.", retryable: false };
        default:
            return { code, category: "odoo", userMessage: "Odoo error.", fix: "See detail; retry if transient.", retryable: false };
    }
}
function inferCode(msg) {
    const m = msg.toLowerCase();
    if (/e_odoo_[a-z_]+/.test(msg))
        return msg.match(/E_ODOO_[A-Z_]+/)?.[0] ?? "E_ODOO_UNKNOWN";
    if (/authentication|access denied|accessdenied|invalid api key|unauthor/i.test(msg))
        return "E_ODOO_AUTH";
    if (/database.*not.*exist|unknown database|wrong db/i.test(m))
        return "E_ODOO_WRONG_DB";
    if (/locknotavailable|deadlock/i.test(m))
        return "E_ODOO_LOCK";
    if (/timeout|timed out/i.test(m))
        return "E_ODOO_TIMEOUT";
    if (/unreachable|econnrefused|enotfound|network/i.test(m))
        return "E_ODOO_UNREACHABLE";
    if (/custom plan|external api/i.test(m))
        return "E_ODOO_API_BLOCKED";
    return "E_ODOO_UNKNOWN";
}
//# sourceMappingURL=diagnostics.js.map
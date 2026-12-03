import { OdooError } from "./types.js";
import { httpJson } from "./http.js";
import { fetchWebVersion, joinUrl, normalizeRpcVersion } from "./version.js";
import { redactString } from "./redact.js";
import { withRetry } from "./retry.js";
let rpcId = 0;
export class JsonRpcTransport {
    adapter = "jsonrpc";
    credentials;
    uid = null;
    constructor(credentials) {
        this.credentials = credentials;
    }
    rpcUrl() {
        return joinUrl(this.credentials.url, "/jsonrpc");
    }
    async call(service, method, args) {
        return withRetry(async () => {
            const payload = {
                jsonrpc: "2.0",
                method: "call",
                params: { service, method, args },
                id: ++rpcId,
            };
            const { status, body } = await httpJson(this.rpcUrl(), { body: payload });
            if (status === 401 || status === 403) {
                throw new OdooError("E_ODOO_AUTH", `Odoo rejected credentials (HTTP ${status})`, { httpStatus: status });
            }
            if (status >= 500) {
                throw new OdooError("E_ODOO_SERVER", `Odoo server error (HTTP ${status})`, { httpStatus: status });
            }
            const res = (body ?? {});
            if (res.error) {
                // Odoo often returns message="Odoo Server Error" with the real UserError in data.message.
                const detail = typeof res.error.data === "object" && res.error.data && "message" in res.error.data
                    ? String(res.error.data.message ?? "")
                    : "";
                const raw = detail || res.error.message || "Odoo RPC error";
                const msg = redactString(raw);
                const isAuth = /authentication|AccessDenied|access denied|session expired/i.test(msg);
                throw new OdooError(isAuth ? "E_ODOO_AUTH" : "E_ODOO_RPC", msg, { httpStatus: status, cause: res.error.data });
            }
            if (status >= 400)
                throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}`, { httpStatus: status, cause: body });
            return res.result;
        });
    }
    async serverVersion() {
        const web = await fetchWebVersion(this.credentials.url);
        if (web && web.version)
            return web;
        const raw = await this.call("common", "version", []);
        return normalizeRpcVersion(raw);
    }
    async authenticate() {
        const { db, username, apiKey } = this.credentials;
        const uid = await this.call("common", "authenticate", [db, username, apiKey, {}]);
        if (uid === false || typeof uid !== "number") {
            throw new OdooError("E_ODOO_AUTH", "Odoo authentication failed (check db, username, API key)");
        }
        this.uid = uid;
        return uid;
    }
    async ensureUid() {
        if (this.uid === null)
            await this.authenticate();
        return this.uid;
    }
    async executeKw(model, method, args, kwargs) {
        const uid = await this.ensureUid();
        const { db, apiKey } = this.credentials;
        return this.call("object", "execute_kw", [db, uid, apiKey, model, method, args, kwargs ?? {}]);
    }
    callMethod(model, method, args, kwargs) {
        return this.executeKw(model, method, args, kwargs);
    }
    async searchRead(model, options = {}) {
        const kwargs = {};
        if (options.fields)
            kwargs["fields"] = options.fields;
        if (options.offset !== undefined)
            kwargs["offset"] = options.offset;
        if (options.limit !== undefined)
            kwargs["limit"] = options.limit;
        if (options.order !== undefined)
            kwargs["order"] = options.order;
        if (options.context)
            kwargs["context"] = options.context;
        return (await this.executeKw(model, "search_read", [options.domain ?? []], kwargs));
    }
    async read(model, ids, fields, kwargs) {
        return (await this.executeKw(model, "read", [ids], { ...(fields ? { fields } : {}), ...kwargs }));
    }
    async search(model, domain, kwargs) {
        return (await this.executeKw(model, "search", [domain ?? []], kwargs));
    }
    async searchCount(model, domain, kwargs) {
        return (await this.executeKw(model, "search_count", [domain ?? []], kwargs));
    }
    async create(model, values, kwargs) {
        return (await this.executeKw(model, "create", [values], kwargs));
    }
    async write(model, ids, values, kwargs) {
        return (await this.executeKw(model, "write", [ids, values], kwargs));
    }
    async unlink(model, ids, kwargs) {
        return (await this.executeKw(model, "unlink", [ids], kwargs));
    }
    async fieldsGet(model, kwargs) {
        return (await this.executeKw(model, "fields_get", [], kwargs));
    }
}
//# sourceMappingURL=json-rpc-transport.js.map
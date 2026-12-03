import { OdooError } from "./types.js";
import { httpJson } from "./http.js";
import { fetchWebVersion, joinUrl } from "./version.js";
import { redactString } from "./redact.js";
import { withRetry } from "./retry.js";
export class Json2Transport {
    adapter = "json2";
    credentials;
    constructor(credentials) {
        this.credentials = credentials;
    }
    headers() {
        return {
            authorization: `bearer ${this.credentials.apiKey}`,
            "x-odoo-database": this.credentials.db,
        };
    }
    async call(model, method, body = {}) {
        return withRetry(async () => {
            const url = joinUrl(this.credentials.url, `/json/2/${model}/${method}`);
            const { status, body: resBody } = await httpJson(url, { body, headers: this.headers() });
            if (status === 401 || status === 403) {
                throw new OdooError("E_ODOO_AUTH", `Odoo rejected API key (HTTP ${status}). On Odoo Online, external API requires a Custom plan; check the API key scope.`, { httpStatus: status });
            }
            if (status >= 500)
                throw new OdooError("E_ODOO_SERVER", `Odoo server error (HTTP ${status})`, { httpStatus: status, cause: resBody });
            if (status >= 400) {
                const msg = redactString(typeof resBody === "string" ? resBody : JSON.stringify(resBody));
                throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}: ${msg}`, { httpStatus: status, cause: resBody });
            }
            return resBody;
        });
    }
    async serverVersion() {
        const web = await fetchWebVersion(this.credentials.url);
        if (web && web.version)
            return web;
        return { version: "", version_info: [], major: null, raw: null };
    }
    async authenticate() {
        try {
            await this.call("res.users", "search_read", { domain: [["id", "=", 1]], fields: ["id"], limit: 1 });
        }
        catch (err) {
            if (err instanceof OdooError && err.code === "E_ODOO_AUTH")
                throw err;
            throw new OdooError("E_ODOO_AUTH", `Odoo JSON-2 authentication failed: ${redactString(String(err))}`, { cause: err });
        }
        return 1;
    }
    callMethod(model, method, args, kwargs) {
        return this.executeKw(model, method, args, kwargs);
    }
    async executeKw(model, method, args, kwargs) {
        const body = { ...(kwargs ?? {}) };
        if (Array.isArray(args) && args.length > 0) {
            if (method === "read" || method === "write" || method === "unlink") {
                body["ids"] = args[0];
                if (method === "write" && args.length > 1)
                    body["vals"] = args[1];
            }
            else if (method === "create") {
                body["vals_list"] = Array.isArray(args[0]) ? args[0] : [args[0]];
            }
            else if (method === "search_read" || method === "search" || method === "search_count") {
                body["domain"] = args[0] ?? [];
            }
            else if (Array.isArray(args[0]) && args[0].every((x) => typeof x === "number")) {
                // Odoo 19 JSON-2: record ids are bound via `ids`, not positional `args`.
                body["ids"] = args[0];
            }
        }
        return this.call(model, method, body);
    }
    async searchRead(model, options = {}) {
        const body = {};
        if (options.domain)
            body["domain"] = options.domain;
        if (options.fields)
            body["fields"] = options.fields;
        if (options.offset !== undefined)
            body["offset"] = options.offset;
        if (options.limit !== undefined)
            body["limit"] = options.limit;
        if (options.order !== undefined)
            body["order"] = options.order;
        if (options.context)
            body["context"] = options.context;
        return this.call(model, "search_read", body);
    }
    async read(model, ids, fields, kwargs) {
        return this.call(model, "read", { ids, ...(fields ? { fields } : {}), ...kwargs });
    }
    async search(model, domain, kwargs) {
        return this.call(model, "search", { domain: domain ?? [], ...kwargs });
    }
    async searchCount(model, domain, kwargs) {
        return this.call(model, "search_count", { domain: domain ?? [], ...kwargs });
    }
    async create(model, values, kwargs) {
        // Odoo 19 JSON-2 `create` binds `vals_list` (list of value dicts); accept a single dict for convenience.
        const vals_list = Array.isArray(values) ? values : [values];
        return this.call(model, "create", { vals_list, ...kwargs });
    }
    async write(model, ids, values, kwargs) {
        // Odoo 19 JSON-2 `write` binds `ids` + `vals` (not flattened value keys).
        return this.call(model, "write", { ids, vals: values, ...kwargs });
    }
    async unlink(model, ids, kwargs) {
        return this.call(model, "unlink", { ids, ...kwargs });
    }
    async fieldsGet(model, kwargs) {
        return this.call(model, "fields_get", { ...kwargs });
    }
}
//# sourceMappingURL=json2-transport.js.map
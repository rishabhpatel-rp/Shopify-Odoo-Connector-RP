import { OdooError } from "./types.js";
import type { OdooAdapter, OdooCredentials, OdooKwargs, OdooRecord, OdooSearchReadOptions, OdooVersionInfo } from "./types.js";
import type { OdooTransport } from "./transport.js";
import { httpJson } from "./http.js";
import { fetchWebVersion, joinUrl, normalizeRpcVersion } from "./version.js";
import { redactString } from "./redact.js";
import { withRetry } from "./retry.js";

interface JsonRpcResponse {
  jsonrpc?: string;
  id?: number | string | null;
  result?: unknown;
  error?: { code?: number; message?: string; data?: unknown };
}

let rpcId = 0;

export class JsonRpcTransport implements OdooTransport {
  readonly adapter: OdooAdapter = "jsonrpc";
  readonly credentials: OdooCredentials;
  private uid: number | null = null;

  constructor(credentials: OdooCredentials) {
    this.credentials = credentials;
  }

  private rpcUrl(): string {
    return joinUrl(this.credentials.url, "/jsonrpc");
  }

  async call<T = unknown>(service: "common" | "object" | "db", method: string, args: unknown[]): Promise<T> {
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
      const res = (body ?? {}) as JsonRpcResponse;
      if (res.error) {
        // Odoo often returns message="Odoo Server Error" with the real UserError in data.message.
        const detail =
          typeof res.error.data === "object" && res.error.data && "message" in res.error.data
            ? String((res.error.data as { message?: unknown }).message ?? "")
            : "";
        const raw = detail || res.error.message || "Odoo RPC error";
        const msg = redactString(raw);
        const isAuth = /authentication|AccessDenied|access denied|session expired/i.test(msg);
        throw new OdooError(isAuth ? "E_ODOO_AUTH" : "E_ODOO_RPC", msg, { httpStatus: status, cause: res.error.data });
      }
      if (status >= 400) throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}`, { httpStatus: status, cause: body });
      return res.result as T;
    });
  }

  async serverVersion(): Promise<OdooVersionInfo> {
    const web = await fetchWebVersion(this.credentials.url);
    if (web && web.version) return web;
    const raw = await this.call<unknown>("common", "version", []);
    return normalizeRpcVersion(raw);
  }

  async authenticate(): Promise<number> {
    const { db, username, apiKey } = this.credentials;
    const uid = await this.call<number | false>("common", "authenticate", [db, username, apiKey, {}]);
    if (uid === false || typeof uid !== "number") {
      throw new OdooError("E_ODOO_AUTH", "Odoo authentication failed (check db, username, API key)");
    }
    this.uid = uid;
    return uid;
  }

  private async ensureUid(): Promise<number> {
    if (this.uid === null) await this.authenticate();
    return this.uid as number;
  }

  async executeKw(model: string, method: string, args: unknown[], kwargs?: OdooKwargs): Promise<unknown> {
    const uid = await this.ensureUid();
    const { db, apiKey } = this.credentials;
    return this.call<unknown>("object", "execute_kw", [db, uid, apiKey, model, method, args, kwargs ?? {}]);
  }

  callMethod(model: string, method: string, args: unknown[], kwargs?: OdooKwargs): Promise<unknown> {
    return this.executeKw(model, method, args, kwargs);
  }

  async searchRead(model: string, options: OdooSearchReadOptions = {}): Promise<OdooRecord[]> {
    const kwargs: OdooKwargs = {};
    if (options.fields) kwargs["fields"] = options.fields;
    if (options.offset !== undefined) kwargs["offset"] = options.offset;
    if (options.limit !== undefined) kwargs["limit"] = options.limit;
    if (options.order !== undefined) kwargs["order"] = options.order;
    if (options.context) kwargs["context"] = options.context;
    return (await this.executeKw(model, "search_read", [options.domain ?? []], kwargs)) as OdooRecord[];
  }

  async read(model: string, ids: number[], fields?: string[], kwargs?: OdooKwargs): Promise<OdooRecord[]> {
    return (await this.executeKw(model, "read", [ids], { ...(fields ? { fields } : {}), ...kwargs })) as OdooRecord[];
  }

  async search(model: string, domain?: OdooSearchReadOptions["domain"], kwargs?: OdooKwargs): Promise<number[]> {
    return (await this.executeKw(model, "search", [domain ?? []], kwargs)) as number[];
  }

  async searchCount(model: string, domain?: OdooSearchReadOptions["domain"], kwargs?: OdooKwargs): Promise<number> {
    return (await this.executeKw(model, "search_count", [domain ?? []], kwargs)) as number;
  }

  async create(model: string, values: OdooKwargs | OdooKwargs[], kwargs?: OdooKwargs): Promise<number | number[]> {
    return (await this.executeKw(model, "create", [values], kwargs)) as number | number[];
  }

  async write(model: string, ids: number[], values: OdooKwargs, kwargs?: OdooKwargs): Promise<boolean> {
    return (await this.executeKw(model, "write", [ids, values], kwargs)) as boolean;
  }

  async unlink(model: string, ids: number[], kwargs?: OdooKwargs): Promise<boolean> {
    return (await this.executeKw(model, "unlink", [ids], kwargs)) as boolean;
  }

  async fieldsGet(model: string, kwargs?: OdooKwargs): Promise<OdooRecord> {
    return (await this.executeKw(model, "fields_get", [], kwargs)) as OdooRecord;
  }
}

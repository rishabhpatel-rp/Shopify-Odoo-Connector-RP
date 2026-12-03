import { OdooError } from "./types.js";
import type { OdooAdapter, OdooCredentials, OdooKwargs, OdooRecord, OdooSearchReadOptions, OdooVersionInfo } from "./types.js";
import type { OdooTransport } from "./transport.js";
import { buildMethodCall, parseXmlRpcResponse } from "./xmlrpc-codec.js";
import { safeFetch } from "./http.js";
import { fetchWebVersion, joinUrl, normalizeRpcVersion } from "./version.js";
import { redactString } from "./redact.js";
import { withRetry } from "./retry.js";

const DEFAULT_TIMEOUT_MS = 30_000;

// Odoo legacy XML-RPC, verified 2026-11-30 against Odoo 16/19 docs (external_api.html):
//   /xmlrpc/2/common , /xmlrpc/2/object ; execute_kw(db, uid, password, model, method, args, kwargs)
//   version() on common returns { server_version, server_version_info, server_serie, protocol_version }
//   XML-RPC + JSON-RPC scheduled for removal in Odoo 22 / Odoo Online 21.1 (per Odoo 19 docs). JSON-2 preferred on 19+.
export class XmlRpcTransport implements OdooTransport {
  readonly adapter: OdooAdapter = "xmlrpc";
  readonly credentials: OdooCredentials;
  private uid: number | null = null;

  constructor(credentials: OdooCredentials) {
    this.credentials = credentials;
  }

  async callRpc(service: "common" | "object", method: string, params: unknown[]): Promise<unknown> {
    return withRetry(() => this.callRpcOnce(service, method, params));
  }

  private async callRpcOnce(service: "common" | "object", method: string, params: unknown[]): Promise<unknown> {
    const url = joinUrl(this.credentials.url, `/xmlrpc/2/${service}`);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    let text: string;
    let status = 0;
    try {
      const res = await safeFetch(url, {
        method: "POST",
        headers: { "content-type": "text/xml", "user-agent": "shopify-odoo-connector/0.0.0" },
        body: buildMethodCall(method, params),
        signal: controller.signal,
      });
      status = res.status;
      text = await res.text();
    } catch (err) {
      if (err instanceof OdooError && err.code === "E_ODOO_SSRF_BLOCKED") throw err; // SSRF not rewrapped
      const isAbort = err instanceof Error && err.name === "AbortError";
      throw new OdooError(isAbort ? "E_ODOO_TIMEOUT" : "E_ODOO_UNREACHABLE", `Odoo XML-RPC failed: ${redactString(String(err))}`, { cause: err });
    } finally {
      clearTimeout(timeout);
    }
    if (status === 401 || status === 403) throw new OdooError("E_ODOO_AUTH", `Odoo rejected credentials (HTTP ${status})`, { httpStatus: status });
    if (status >= 500) throw new OdooError("E_ODOO_SERVER", `Odoo server error (HTTP ${status})`, { httpStatus: status });
    if (status >= 400) throw new OdooError("E_ODOO_HTTP", `Odoo HTTP ${status}`, { httpStatus: status, cause: text });
    try {
      return parseXmlRpcResponse(text);
    } catch (err) {
      if (err instanceof OdooError && err.code === "E_ODOO_XMLRPC_FAULT") {
        const msg = err.message;
        const isAuth = /authentication|AccessDenied|access denied|Session expired/i.test(msg);
        throw new OdooError(isAuth ? "E_ODOO_AUTH" : "E_ODOO_XMLRPC_FAULT", redactString(msg), { cause: err.cause });
      }
      throw err;
    }
  }

  async serverVersion(): Promise<OdooVersionInfo> {
    const web = await fetchWebVersion(this.credentials.url);
    if (web && web.version) return web;
    const raw = await this.callRpc("common", "version", []);
    return normalizeRpcVersion(raw);
  }

  async authenticate(): Promise<number> {
    const { db, username, apiKey } = this.credentials;
    const uid = (await this.callRpc("common", "authenticate", [db, username, apiKey, {}])) as number | false;
    if (uid === false || typeof uid !== "number") throw new OdooError("E_ODOO_AUTH", "Odoo authentication failed (check db, username, API key)");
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
    return this.callRpc("object", "execute_kw", [db, uid, apiKey, model, method, args, kwargs ?? {}]);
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

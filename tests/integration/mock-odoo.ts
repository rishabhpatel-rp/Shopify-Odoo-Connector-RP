import { createServer, type Server, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

export interface MockOdooOptions {
  version?: string;
  versionInfo?: Array<number | string>;
  apiKey?: string;
  db?: string;
  records?: Record<string, Array<Record<string, unknown>>>;
}

export class MockOdoo {
  private server: Server;
  readonly version: string;
  readonly versionInfo: Array<number | string>;
  readonly apiKey: string;
  readonly db: string;
  readonly records: Record<string, Array<Record<string, unknown>>>;
  requests: Array<{ url: string; body: unknown; headers: Record<string, unknown> }> = [];
  private port = 0;

  constructor(opts: MockOdooOptions = {}) {
    this.version = opts.version ?? "16.0";
    this.versionInfo = opts.versionInfo ?? [16, 0, 0, "final", 0];
    this.apiKey = opts.apiKey ?? "test-key";
    this.db = opts.db ?? "testdb";
    this.records = opts.records ?? { "res.partner": [{ id: 1, name: "Acme", email: "a@b.c" }] };
    this.server = createServer((req, res) => this.handle(req, res));
  }

  async start(): Promise<string> {
    await new Promise<void>((resolve) => this.server.listen(0, "127.0.0.1", resolve));
    this.port = (this.server.address() as AddressInfo).port;
    return `http://127.0.0.1:${this.port}`;
  }

  async stop(): Promise<void> {
    await new Promise<void>((resolve, reject) => this.server.close((e) => (e ? reject(e) : resolve())));
  }

  get baseUrl(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  private async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    const raw = Buffer.concat(chunks).toString("utf8");
    let body: unknown = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = raw;
    }
    const url: string = req.url ?? "";
    this.requests.push({ url, body, headers: req.headers });

    if (req.method === "GET" && url.startsWith("/web/version")) {
      return json(res, { version_info: this.versionInfo, version: this.version });
    }

    const major = Number(this.version.split(".")[0]);
    const isJson2 = major >= 19;

    // JSON-2: POST /json/2/<model>/<method>
    const json2 = /^\/json\/2\/([^/]+)\/([^/]+)$/.exec(url);
    if (json2) {
      if (req.headers["authorization"] !== `bearer ${this.apiKey}`) return json(res, { message: "Unauthorized" }, 401);
      const [, model, method] = json2;
      return json(res, this.dispatch(model ?? "", method ?? "", body ?? {}, true));
    }

    // JSON-RPC /jsonrpc
    if (url.startsWith("/jsonrpc")) {
      const rpc = body as { method?: string; params?: { service?: string; method?: string; args?: unknown[] }; id?: unknown };
      const service = rpc.params?.service ?? "";
      const method = rpc.params?.method ?? "";
      const args = rpc.params?.args ?? [];
      if (service === "common" && method === "version") {
        return json(res, { jsonrpc: "2.0", id: rpc.id ?? null, result: { server_version: this.version, server_version_info: this.versionInfo, server_serie: this.version, protocol_version: 1 } });
      }
      if (service === "common" && (method === "authenticate" || method === "login")) {
        const key = args[2];
        if (key !== this.apiKey) return json(res, { jsonrpc: "2.0", id: rpc.id ?? null, result: false });
        return json(res, { jsonrpc: "2.0", id: rpc.id ?? null, result: 2 });
      }
      if (service === "object" && method === "execute_kw") {
        if (args[2] !== this.apiKey) return json(res, { jsonrpc: "2.0", id: rpc.id ?? null, error: { code: 100, message: "Access Denied", data: {} } });
        const [, , , model, m, margs, kwargs] = args as [string, number, string, string, string, unknown[], Record<string, unknown>];
        return json(res, { jsonrpc: "2.0", id: rpc.id ?? null, result: this.dispatch(model ?? "", m ?? "", { ...(kwargs ?? {}), __args: margs ?? [] }, false) });
      }
      return json(res, { jsonrpc: "2.0", id: rpc.id ?? null, result: null });
    }

    json(res, { error: "not found" }, 404);
    void isJson2;
  }

  private dispatch(model: string, method: string, body: Record<string, unknown>, _json2: boolean): unknown {
    const rows = this.records[model] ?? [];
    const kwargsArgs = (body["__args"] as unknown[] | undefined) ?? [];
    switch (method) {
      case "search_read": {
        const domain = (body["domain"] ?? kwargsArgs[0] ?? []) as unknown[];
        const fields = body["fields"] as string[] | undefined;
        const limit = body["limit"] as number | undefined;
        const offset = (body["offset"] as number | undefined) ?? 0;
        let result = rows;
        if (Array.isArray(domain) && domain.length > 0) result = applySimpleDomain(rows, domain);
        result = result.slice(offset, limit !== undefined ? offset + limit : undefined);
        if (fields) result = result.map((r) => pick(r, fields));
        return result;
      }
      case "search":
        return rows.map((r) => r["id"]);
      case "search_count":
        return rows.length;
      case "read":
        return rows;
      case "fields_get":
        return {};
      case "create":
        return rows.length + 1;
      case "write":
        return true;
      case "unlink":
        return true;
      default:
        return null;
    }
  }
}

function pick(r: Record<string, unknown>, fields: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (f in r) out[f] = r[f];
  if ("id" in r) out["id"] = r["id"];
  return out;
}

function applySimpleDomain(rows: Array<Record<string, unknown>>, domain: unknown[]): Array<Record<string, unknown>> {
  const triples = domain.filter((d) => Array.isArray(d)) as Array<[string, string, unknown]>;
  return rows.filter((r) =>
    triples.every(([field, op, value]) => {
      const v = r[field];
      switch (op) {
        case "=":
          return v === value;
        case "!=":
          return v !== value;
        case "ilike":
          return typeof v === "string" && typeof value === "string" && v.toLowerCase().includes(value.toLowerCase());
        default:
          return true;
      }
    }),
  );
}

function json(res: ServerResponse, body: unknown, status = 200): void {
  res.statusCode = status;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify(body));
}

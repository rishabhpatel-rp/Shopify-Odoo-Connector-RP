import { OdooError } from "./types.js";
import { redactString } from "./redact.js";

export interface HttpJsonOptions {
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs?: number;
  method?: string;
}

const DEFAULT_TIMEOUT_MS = 30_000;

export async function httpJson(url: string, opts: HttpJsonOptions = {}): Promise<{ status: number; body: unknown }> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), opts.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  let res: Response;
  try {
    const headers = {
      "content-type": "application/json",
      "user-agent": "shopify-odoo-connector/0.0.0",
      ...opts.headers,
    };
    const init: RequestInit = {
      method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
      headers,
      signal: controller.signal,
      redirect: "error",
    };
    if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
    res = await fetch(url, init);
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    throw new OdooError(
      isAbort ? "E_ODOO_TIMEOUT" : "E_ODOO_UNREACHABLE",
      isAbort ? `Odoo request timed out after ${opts.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms` : `Odoo request failed: ${redactString(String(err))}`,
      { cause: err },
    );
  } finally {
    clearTimeout(timeout);
  }

  const text = await res.text();
  let body: unknown = null;
  if (text.length > 0) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  return { status: res.status, body };
}

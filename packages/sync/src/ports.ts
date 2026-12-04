import type { OdooTransport } from "@shopify-odoo/odoo-client";
import type { OdooRecord } from "@shopify-odoo/odoo-client";
import type { OdooSyncPort, ShopifySyncPort } from "./handlers/types.js";

/** Adapt a connected OdooTransport to the handler `OdooSyncPort`. */
export function odooSyncPortFromTransport(transport: OdooTransport, odooMajorVersion?: number, companyId?: number | null): OdooSyncPort {
  return {
    ...(odooMajorVersion !== undefined ? { odooMajorVersion } : {}),
    ...(companyId !== undefined ? { companyId } : {}),
    async searchRead(model: string, domain: unknown[], fields: string[], limit?: number): Promise<OdooRecord[]> {
      return transport.searchRead(model, { domain: domain as never, fields, ...(limit !== undefined ? { limit } : {}) });
    },
    async create(model: string, values: OdooRecord, kwargs?: Record<string, unknown>): Promise<number> {
      const id = await transport.create(model, values, kwargs);
      return Array.isArray(id) ? id[0]! : id;
    },
    async write(model: string, ids: number[], values: OdooRecord): Promise<boolean> {
      return transport.write(model, ids, values);
    },
    async callMethod(model: string, method: string, args: unknown[], kwargs?: Record<string, unknown>): Promise<unknown> {
      return transport.callMethod(model, method, args, kwargs);
    },
  };
}

/** Admin GraphQL client shape from @shopify/shopify-app-react-router `authenticate.admin`. */
export interface ShopifyAdminLike {
  graphql(query: string, options?: { variables?: Record<string, unknown> }): Promise<Response>;
}

/** Adapt a Shopify admin GraphQL client to handler `ShopifySyncPort`. */
export function shopifySyncPortFromAdmin(admin: ShopifyAdminLike): ShopifySyncPort {
  return {
    async graphql<T = Record<string, unknown>>(query: string, variables?: Record<string, unknown>) {
      const res = await admin.graphql(query, variables ? { variables } : undefined);
      const json = (await res.json()) as { data?: T; errors?: unknown; extensions?: unknown };
      const topErrors = Array.isArray((json as { errors?: unknown[] }).errors)
        ? ((json as { errors: { message?: string }[] }).errors).map((e) => ({ message: String(e.message ?? "error") }))
        : [];
      const userErrors = extractUserErrors(json.data) ;
      return { data: json.data, userErrors: [...topErrors, ...userErrors] };
    },
  };
}

function extractUserErrors(data: unknown): Array<{ message: string }> {
  if (!data || typeof data !== "object") return [];
  const out: Array<{ message: string }> = [];
  const walk = (v: unknown): void => {
    if (!v || typeof v !== "object") return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
      if (k === "userErrors" && Array.isArray(val)) {
        for (const e of val as { message?: string }[]) out.push({ message: String(e.message ?? "userError") });
      } else walk(val);
    }
  };
  walk(data);
  return out;
}

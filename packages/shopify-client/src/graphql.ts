import { SHOPIFY_GRAPHQL_PATH } from "./api-version.js";

/** Injected fetch from Shopify app `admin.graphql` or a test double. */
export type AdminFetch = (url: string, init: RequestInit) => Promise<Response>;

export interface ShopifyUserError {
  field?: string[] | null;
  message: string;
  code?: string;
}

export class ShopifyGraphqlHttpError extends Error {
  readonly status: number;
  readonly body: string;

  constructor(status: number, body: string) {
    super(`Shopify GraphQL HTTP ${String(status)}`);
    this.name = "ShopifyGraphqlHttpError";
    this.status = status;
    this.body = body;
  }
}

export class ShopifyGraphqlTopLevelError extends Error {
  readonly errors: ReadonlyArray<{ message: string }>;

  constructor(errors: ReadonlyArray<{ message: string }>) {
    super(errors.map((e) => e.message).join("; ") || "GraphQL request failed");
    this.name = "ShopifyGraphqlTopLevelError";
    this.errors = errors;
  }
}

export class ShopifyGraphqlUserErrors extends Error {
  readonly userErrors: ReadonlyArray<ShopifyUserError>;

  constructor(userErrors: ReadonlyArray<ShopifyUserError>) {
    super(userErrors.map((e) => e.message).join("; ") || "GraphQL userErrors");
    this.name = "ShopifyGraphqlUserErrors";
    this.userErrors = userErrors;
  }
}

export interface GraphqlRequestOptions {
  /** Default: {@link SHOPIFY_GRAPHQL_PATH} */
  path?: string;
  /** When true (default), throw {@link ShopifyGraphqlUserErrors} if any userErrors are present. */
  failOnUserErrors?: boolean;
  /** When true (default), throw {@link ShopifyGraphqlTopLevelError} on top-level `errors`. */
  failOnTopLevelErrors?: boolean;
}

export interface GraphqlRequestResult<TData> {
  data: TData | undefined;
  userErrors: ShopifyUserError[];
  topLevelErrors: Array<{ message: string }>;
}

type JsonObject = Record<string, unknown>;

function isObject(v: unknown): v is JsonObject {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Depth-first collect every `userErrors` array on mutation payloads. */
export function extractUserErrors(data: unknown): ShopifyUserError[] {
  const out: ShopifyUserError[] = [];
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (!isObject(node)) return;
    const raw = node["userErrors"];
    if (Array.isArray(raw)) {
      for (const e of raw) {
        if (isObject(e) && typeof e["message"] === "string") {
          const field = e["field"];
          const entry: ShopifyUserError = { message: e["message"] };
          if (Array.isArray(field)) {
            entry.field = field.filter((f): f is string => typeof f === "string");
          } else if (field === null) {
            entry.field = null;
          }
          if (typeof e["code"] === "string") entry.code = e["code"];
          out.push(entry);
        }
      }
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(data);
  return out;
}

/**
 * Thin Admin GraphQL helper: POST JSON body, parse `errors` + nested `userErrors`.
 * Wired for live Shopify via injected `adminFetch` (Phase 4+).
 */
export async function graphqlRequest<TData = JsonObject>(
  adminFetch: AdminFetch,
  query: string,
  variables?: Record<string, unknown>,
  options: GraphqlRequestOptions = {},
): Promise<GraphqlRequestResult<TData>> {
  const path = options.path ?? SHOPIFY_GRAPHQL_PATH;
  const failOnUserErrors = options.failOnUserErrors !== false;
  const failOnTopLevelErrors = options.failOnTopLevelErrors !== false;

  const body: { query: string; variables?: Record<string, unknown> } = { query };
  if (variables !== undefined) body.variables = variables;

  const res = await adminFetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new ShopifyGraphqlHttpError(res.status, await res.text());
  }

  const json = (await res.json()) as {
    data?: TData;
    errors?: Array<{ message: string }>;
  };

  const topLevelErrors = json.errors ?? [];
  if (failOnTopLevelErrors && topLevelErrors.length > 0) {
    throw new ShopifyGraphqlTopLevelError(topLevelErrors);
  }

  const userErrors = extractUserErrors(json.data);
  if (failOnUserErrors && userErrors.length > 0) {
    throw new ShopifyGraphqlUserErrors(userErrors);
  }

  return {
    data: json.data,
    userErrors,
    topLevelErrors,
  };
}
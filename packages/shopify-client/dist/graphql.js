import { SHOPIFY_GRAPHQL_PATH } from "./api-version.js";
export class ShopifyGraphqlHttpError extends Error {
    status;
    body;
    constructor(status, body) {
        super(`Shopify GraphQL HTTP ${String(status)}`);
        this.name = "ShopifyGraphqlHttpError";
        this.status = status;
        this.body = body;
    }
}
export class ShopifyGraphqlTopLevelError extends Error {
    errors;
    constructor(errors) {
        super(errors.map((e) => e.message).join("; ") || "GraphQL request failed");
        this.name = "ShopifyGraphqlTopLevelError";
        this.errors = errors;
    }
}
export class ShopifyGraphqlUserErrors extends Error {
    userErrors;
    constructor(userErrors) {
        super(userErrors.map((e) => e.message).join("; ") || "GraphQL userErrors");
        this.name = "ShopifyGraphqlUserErrors";
        this.userErrors = userErrors;
    }
}
function isObject(v) {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}
/** Depth-first collect every `userErrors` array on mutation payloads. */
export function extractUserErrors(data) {
    const out = [];
    const walk = (node) => {
        if (Array.isArray(node)) {
            for (const item of node)
                walk(item);
            return;
        }
        if (!isObject(node))
            return;
        const raw = node["userErrors"];
        if (Array.isArray(raw)) {
            for (const e of raw) {
                if (isObject(e) && typeof e["message"] === "string") {
                    const field = e["field"];
                    const entry = { message: e["message"] };
                    if (Array.isArray(field)) {
                        entry.field = field.filter((f) => typeof f === "string");
                    }
                    else if (field === null) {
                        entry.field = null;
                    }
                    if (typeof e["code"] === "string")
                        entry.code = e["code"];
                    out.push(entry);
                }
            }
        }
        for (const value of Object.values(node))
            walk(value);
    };
    walk(data);
    return out;
}
/**
 * Thin Admin GraphQL helper: POST JSON body, parse `errors` + nested `userErrors`.
 * Wired for live Shopify via injected `adminFetch` (Phase 4+).
 */
export async function graphqlRequest(adminFetch, query, variables, options = {}) {
    const path = options.path ?? SHOPIFY_GRAPHQL_PATH;
    const failOnUserErrors = options.failOnUserErrors !== false;
    const failOnTopLevelErrors = options.failOnTopLevelErrors !== false;
    const body = { query };
    if (variables !== undefined)
        body.variables = variables;
    const res = await adminFetch(path, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify(body),
    });
    if (!res.ok) {
        throw new ShopifyGraphqlHttpError(res.status, await res.text());
    }
    const json = (await res.json());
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
//# sourceMappingURL=graphql.js.map
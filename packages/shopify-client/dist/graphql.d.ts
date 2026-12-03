/** Injected fetch from Shopify app `admin.graphql` or a test double. */
export type AdminFetch = (url: string, init: RequestInit) => Promise<Response>;
export interface ShopifyUserError {
    field?: string[] | null;
    message: string;
    code?: string;
}
export declare class ShopifyGraphqlHttpError extends Error {
    readonly status: number;
    readonly body: string;
    constructor(status: number, body: string);
}
export declare class ShopifyGraphqlTopLevelError extends Error {
    readonly errors: ReadonlyArray<{
        message: string;
    }>;
    constructor(errors: ReadonlyArray<{
        message: string;
    }>);
}
export declare class ShopifyGraphqlUserErrors extends Error {
    readonly userErrors: ReadonlyArray<ShopifyUserError>;
    constructor(userErrors: ReadonlyArray<ShopifyUserError>);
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
    topLevelErrors: Array<{
        message: string;
    }>;
}
type JsonObject = Record<string, unknown>;
/** Depth-first collect every `userErrors` array on mutation payloads. */
export declare function extractUserErrors(data: unknown): ShopifyUserError[];
/**
 * Thin Admin GraphQL helper: POST JSON body, parse `errors` + nested `userErrors`.
 * Wired for live Shopify via injected `adminFetch` (Phase 4+).
 */
export declare function graphqlRequest<TData = JsonObject>(adminFetch: AdminFetch, query: string, variables?: Record<string, unknown>, options?: GraphqlRequestOptions): Promise<GraphqlRequestResult<TData>>;
export {};
//# sourceMappingURL=graphql.d.ts.map
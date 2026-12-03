import { describe, expect, it, vi } from "vitest";
import { extractUserErrors, graphqlRequest, ShopifyGraphqlHttpError, ShopifyGraphqlTopLevelError, ShopifyGraphqlUserErrors, } from "./graphql.js";
describe("graphqlRequest", () => {
    const mutation = `mutation productCreate($input: ProductInput!) { productCreate(input: $input) { product { id } userErrors { field message } } }`;
    it("returns data when the response is clean", async () => {
        const adminFetch = vi.fn(async () => Response.json({
            data: { productCreate: { product: { id: "gid://shopify/Product/1" }, userErrors: [] } },
        }));
        const result = await graphqlRequest(adminFetch, mutation, { input: { title: "T" } });
        expect(result.data).toEqual({ productCreate: { product: { id: "gid://shopify/Product/1" }, userErrors: [] } });
        expect(result.userErrors).toEqual([]);
        expect(adminFetch).toHaveBeenCalledWith("/admin/api/2026-10/graphql.json", expect.objectContaining({ method: "POST" }));
    });
    it("throws on HTTP error", async () => {
        const adminFetch = vi.fn(async () => new Response("rate limited", { status: 429 }));
        await expect(graphqlRequest(adminFetch, mutation)).rejects.toBeInstanceOf(ShopifyGraphqlHttpError);
    });
    it("throws on top-level GraphQL errors", async () => {
        const adminFetch = vi.fn(async () => Response.json({ errors: [{ message: "Throttled" }], data: null }));
        await expect(graphqlRequest(adminFetch, mutation)).rejects.toBeInstanceOf(ShopifyGraphqlTopLevelError);
    });
    it("throws on nested userErrors by default", async () => {
        const adminFetch = vi.fn(async () => Response.json({
            data: {
                productCreate: {
                    product: null,
                    userErrors: [{ field: ["title"], message: "Title can't be blank" }],
                },
            },
        }));
        await expect(graphqlRequest(adminFetch, mutation)).rejects.toBeInstanceOf(ShopifyGraphqlUserErrors);
    });
    it("can return userErrors without throwing", async () => {
        const adminFetch = vi.fn(async () => Response.json({
            data: {
                productCreate: {
                    product: null,
                    userErrors: [{ message: "Duplicate" }],
                },
            },
        }));
        const result = await graphqlRequest(adminFetch, mutation, undefined, { failOnUserErrors: false });
        expect(result.userErrors).toEqual([{ message: "Duplicate" }]);
    });
});
describe("extractUserErrors", () => {
    it("collects userErrors from nested mutation payloads", () => {
        const data = {
            a: { userErrors: [{ message: "one" }] },
            b: [{ userErrors: [{ field: ["sku"], message: "two" }] }],
        };
        expect(extractUserErrors(data)).toEqual([
            { message: "one" },
            { field: ["sku"], message: "two" },
        ]);
    });
});
//# sourceMappingURL=graphql.test.js.map
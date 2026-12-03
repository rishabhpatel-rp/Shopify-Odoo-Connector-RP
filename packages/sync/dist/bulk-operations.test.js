import { describe, expect, it } from "vitest";
import { parseBulkJsonl, parseBulkJsonlLine, jsonlFetchPageFactory, bulkQueryForEntity, BULK_OPERATION_RUN_QUERY, BULK_OPERATIONS_QUERY } from "./bulk-operations.js";
describe("Wave E6 Bulk Operations JSONL", () => {
    it("parses JSONL lines into ImportItems (id / __parentId; skips blanks + invalid)", () => {
        const jsonl = [
            `{"id":"gid://shopify/Product/1","title":"A"}`,
            `{"id":"gid://shopify/ProductVariant/9","__parentId":"gid://shopify/Product/1","sku":"X"}`,
            ``,
            `not json`,
        ].join("\n");
        const items = parseBulkJsonl(jsonl);
        expect(items).toHaveLength(2);
        expect(items[0].id).toBe("gid://shopify/Product/1");
        expect(items[1].id).toBe("gid://shopify/ProductVariant/9");
        expect(parseBulkJsonlLine("   ")).toBeNull();
        expect(parseBulkJsonlLine("{bad")).toBeNull();
    });
    it("jsonlFetchPageFactory pages with line cursor, resumable", async () => {
        const jsonl = Array.from({ length: 5 }, (_, i) => `{"id":"gid://shopify/Product/${i}"}`).join("\n");
        const fetchPage = jsonlFetchPageFactory(jsonl);
        const p1 = await fetchPage("s", "product", null, 2);
        expect(p1.items.map((i) => i.id)).toEqual(["gid://shopify/Product/0", "gid://shopify/Product/1"]);
        expect(p1.nextCursor).toBe("2");
        const p2 = await fetchPage("s", "product", p1.nextCursor, 2);
        expect(p2.items.map((i) => i.id)).toEqual(["gid://shopify/Product/2", "gid://shopify/Product/3"]);
        const p3 = await fetchPage("s", "product", p2.nextCursor, 2);
        expect(p3.items.map((i) => i.id)).toEqual(["gid://shopify/Product/4"]);
        expect(p3.nextCursor).toBeNull();
    });
    it("bulk queries per entity + validated GraphQL strings", () => {
        expect(bulkQueryForEntity("product")).toContain("products");
        expect(bulkQueryForEntity("order")).toContain("orders");
        expect(bulkQueryForEntity("customer")).toContain("customers");
        expect(BULK_OPERATION_RUN_QUERY).toContain("bulkOperationRunQuery");
        expect(BULK_OPERATIONS_QUERY).toContain("bulkOperations");
    });
});
//# sourceMappingURL=bulk-operations.test.js.map
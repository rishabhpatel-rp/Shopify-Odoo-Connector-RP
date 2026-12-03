import type { ImportPage, ImportItem } from "./import-runner.js";
/** Wave E6 Shopify Bulk Operations JSONL historical import (products/orders/customers). */
/** Validated Admin API 2026-10 `bulkOperationRunQuery`. Bulk queries take no first/last. */
export declare const BULK_OPERATION_RUN_QUERY = "#graphql\nmutation BulkOperationRunQuery($query: String!) {\n  bulkOperationRunQuery(query: $query) {\n    bulkOperation { id status }\n    userErrors { field message }\n  }\n}";
/** Validated Admin API 2026-10 `bulkOperations` (NOT deprecated `currentBulkOperation`). */
export declare const BULK_OPERATIONS_QUERY = "#graphql\nquery BulkOperations($first: Int!) {\n  bulkOperations(first: $first) {\n    nodes { id status errorCode objectCount url partialDataUrl type }\n  }\n}";
export type BulkImportEntity = "product" | "order" | "customer";
/** Bulk query per entity (Shopify Bulk Operations JSONL; read_orders; `read_all_orders` for >60d needs approval). */
export declare function bulkQueryForEntity(entity: BulkImportEntity): string;
export interface BulkJsonlLine {
    id?: string;
    __parentId?: string;
    [k: string]: unknown;
}
/** Parse one Bulk Operations JSONL line → ImportItem (stable id = GID or __parentId). Null on blank/invalid. */
export declare function parseBulkJsonlLine(line: string): ImportItem | null;
/** All non-blank JSONL lines → ImportItem[]. */
export declare function parseBulkJsonl(jsonl: string): ImportItem[];
/**
 * Wave E6 resumable source: turn a downloaded Bulk Operations JSONL document into a `fetchPage`
 * with a line-index `cursor` compatible with `processImport`. Re-scans are safe (appliedIds dedupe).
 */
export declare function jsonlFetchPageFactory(jsonl: string): (shopId: string, entity: string, cursor: string | null, pageSize: number) => Promise<ImportPage>;
//# sourceMappingURL=bulk-operations.d.ts.map
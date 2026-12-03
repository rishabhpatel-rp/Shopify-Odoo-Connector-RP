import type { ImportPage, ImportItem } from "./import-runner.js";

/** Wave E6 Shopify Bulk Operations JSONL historical import (products/orders/customers). */

/** Validated Admin API 2026-10 `bulkOperationRunQuery`. Bulk queries take no first/last. */
export const BULK_OPERATION_RUN_QUERY = `#graphql
mutation BulkOperationRunQuery($query: String!) {
  bulkOperationRunQuery(query: $query) {
    bulkOperation { id status }
    userErrors { field message }
  }
}`;

/** Validated Admin API 2026-10 `bulkOperations` (NOT deprecated `currentBulkOperation`). */
export const BULK_OPERATIONS_QUERY = `#graphql
query BulkOperations($first: Int!) {
  bulkOperations(first: $first) {
    nodes { id status errorCode objectCount url partialDataUrl type }
  }
}`;

export type BulkImportEntity = "product" | "order" | "customer";

/** Bulk query per entity (Shopify Bulk Operations JSONL; read_orders; `read_all_orders` for >60d needs approval). */
export function bulkQueryForEntity(entity: BulkImportEntity): string {
  switch (entity) {
    case "product":
      return `{ products { edges { node { id title handle status } } } }`;
    case "order":
      return `{ orders { edges { node { id name createdAt displayFinancialStatus totalPriceSet { shopMoney { amount currencyCode } } } } } }`;
    case "customer":
      return `{ customers { edges { node { id firstName lastName email } } } }`;
  }
}

export interface BulkJsonlLine {
  id?: string;
  __parentId?: string;
  [k: string]: unknown;
}

/** Parse one Bulk Operations JSONL line → ImportItem (stable id = GID or __parentId). Null on blank/invalid. */
export function parseBulkJsonlLine(line: string): ImportItem | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  try {
    const obj = JSON.parse(trimmed) as BulkJsonlLine;
    const id = typeof obj.id === "string" ? obj.id : typeof obj.__parentId === "string" ? obj.__parentId : null;
    if (!id) return null;
    return { id, payload: obj };
  } catch {
    return null;
  }
}

/** All non-blank JSONL lines → ImportItem[]. */
export function parseBulkJsonl(jsonl: string): ImportItem[] {
  return jsonl.split(/\r?\n/).map(parseBulkJsonlLine).filter((x): x is ImportItem => x !== null);
}

/**
 * Wave E6 resumable source: turn a downloaded Bulk Operations JSONL document into a `fetchPage`
 * with a line-index `cursor` compatible with `processImport`. Re-scans are safe (appliedIds dedupe).
 */
export function jsonlFetchPageFactory(jsonl: string): (shopId: string, entity: string, cursor: string | null, pageSize: number) => Promise<ImportPage> {
  const items = parseBulkJsonl(jsonl);
  return async (_shopId, _entity, cursor, pageSize) => {
    const start = cursor ? Math.max(0, Number(cursor) || 0) : 0;
    const slice = items.slice(start, start + Math.max(1, pageSize));
    const nextStart = start + slice.length;
    return { items: slice, nextCursor: nextStart < items.length ? String(nextStart) : null };
  };
}

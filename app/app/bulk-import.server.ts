/**
 * Wave E6 Shopify Bulk Operations (async JSONL) for historical import.
 * `bulkOperationRunQuery` + `bulkOperations` (validated Admin API 2026-10).
 * Resumable: caller persists `bulkOperationId`, polls, downloads JSONL, processes with `jsonlFetchPageFactory`.
 */
import { BULK_OPERATION_RUN_QUERY, BULK_OPERATIONS_QUERY, bulkQueryForEntity, type BulkImportEntity } from "@shopify-odoo/sync";
import { unauthenticated } from "./shopify.server";

export interface BulkOperationInfo {
  id: string;
  status: string; // CREATED | RUNNING | COMPLETED | FAILED | CANCELED | EXPIRED
  errorCode?: string | null;
  objectCount?: string | number | null;
  url?: string | null;
  partialDataUrl?: string | null;
  type?: string | null;
}

export async function startBulkOperation(shopId: string, entity: BulkImportEntity): Promise<BulkOperationInfo> {
  const { admin } = await unauthenticated.admin(shopId);
  const res = await admin.graphql(BULK_OPERATION_RUN_QUERY, { variables: { query: bulkQueryForEntity(entity) } });
  const json = (await res.json()) as { data?: { bulkOperationRunQuery?: { bulkOperation?: BulkOperationInfo | null; userErrors?: { message: string }[] } } };
  const payload = json.data?.bulkOperationRunQuery;
  if (payload?.userErrors?.length) throw new Error(`bulkOperationRunQuery userErrors: ${payload.userErrors.map((e) => e.message).join("; ")}`);
  if (!payload?.bulkOperation) throw new Error("bulkOperationRunQuery returned no bulkOperation");
  return payload.bulkOperation;
}

export async function getBulkOperation(shopId: string, id: string): Promise<BulkOperationInfo | null> {
  const { admin } = await unauthenticated.admin(shopId);
  const res = await admin.graphql(BULK_OPERATIONS_QUERY, { variables: { first: 250 } });
  const json = (await res.json()) as { data?: { bulkOperations?: { nodes?: BulkOperationInfo[] } } };
  return (json.data?.bulkOperations?.nodes ?? []).find((n) => n.id === id) ?? null;
}

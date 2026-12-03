/**
 * Wave E6 historical import wiring: app `fetchPage` + `apply` for `@shopify-odoo/sync` `processImport`.
 * - `shopifyFetchPage`: cursor-paginated Shopify GraphQL (products/orders/customers) fallback source.
 * - Bulk Operations JSONL source: use `jsonlFetchPageFactory` from `@shopify-odoo/sync`.
 * - `applyImportItem`: re-emit the item as a `schedule` job to the normal entity handler (idempotent upsert).
 */
import type { ImportPage, ImportItem, BulkImportEntity } from "@shopify-odoo/sync";
import { unauthenticated } from "./shopify.server";
import { enqueueSyncJob } from "./persistence.server";

const PAGE_QUERIES: Record<BulkImportEntity, { field: string; node: string }> = {
  product: { field: "products", node: "id title handle status" },
  order: { field: "orders", node: "id name createdAt displayFinancialStatus" },
  customer: { field: "customers", node: "id firstName lastName email" },
};

function entityToField(entity: string): { field: string; node: string } {
  if (entity === "order") return PAGE_QUERIES.order;
  if (entity === "customer") return PAGE_QUERIES.customer;
  return PAGE_QUERIES.product;
}

/** Cursor-paginated Shopify GraphQL fetchPage (`pageInfo.endCursor`). Raw GraphQL nodes. */
export async function shopifyFetchPage(shopId: string, entity: string, cursor: string | null, pageSize: number): Promise<ImportPage> {
  const { admin } = await unauthenticated.admin(shopId);
  const { field, node } = entityToField(entity);
  const query = `#graphql
    query ImportPage($first: Int!, $cursor: String) {
      ${field}(first: $first, after: $cursor) {
        pageInfo { hasNextPage endCursor }
        nodes { ${node} }
      }
    }`;
  const res = await admin.graphql(query, { variables: { first: Math.max(1, pageSize), cursor: cursor ?? null } });
  const json = (await res.json()) as { data?: Record<string, { pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }; nodes?: unknown[] }> };
  const conn = json.data?.[field];
  const nodes = Array.isArray(conn?.nodes) ? conn!.nodes : [];
  const items: ImportItem[] = nodes.map((n) => {
    const rec = (n ?? {}) as Record<string, unknown>;
    const id = typeof rec["id"] === "string" ? rec["id"] : `${field}-${JSON.stringify(rec).slice(0, 40)}`;
    return { id, payload: rec };
  });
  return { items, nextCursor: conn?.pageInfo?.hasNextPage ? (conn.pageInfo.endCursor ?? null) : null };
}

const ENTITY_TO_TOPIC: Record<string, string> = { product: "products/create", order: "orders/create", customer: "customers/create" };

/** Apply one imported item → schedule job to the normal entity handler (idempotent upsert). */
export async function applyImportItem(shopId: string, entity: string, item: ImportItem): Promise<void> {
  const payload = (item.payload && typeof item.payload === "object" && !Array.isArray(item.payload) ? item.payload : {}) as Record<string, unknown>;
  await enqueueSyncJob({
    shopId,
    entityType: entity,
    entityId: item.id,
    direction: "shopify_to_odoo",
    source: "schedule",
    payload,
    operation: "upsert",
    idempotencyKey: `import:${shopId}:${entity}:${item.id}`,
  });
  // `source` schedule + raw node; handlers needing webhook shape re-run adaptWebhookPayload downstream.
  void ENTITY_TO_TOPIC;
}

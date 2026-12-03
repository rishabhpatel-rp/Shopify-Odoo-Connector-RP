import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { enqueueSyncJob } from "../persistence.server";
import { resolveLocale, t, type Locale } from "../i18n";
import { manualDirectionForEntity } from "@shopify-odoo/sync";

const PAGE_SIZE = 50;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({ request });
  const shopDomain = shopId;
  const url = new URL(request.url);
  const entity = url.searchParams.get("entity") ?? "product";
  const status = url.searchParams.get("status") ?? "";
  const page = Math.max(0, Number(url.searchParams.get("page") ?? "0"));

  const where = {
    shopId,
    entityType: entity,
    ...(status ? { status } : {}),
  };

  const [records, total, connection] = await Promise.all([
    prisma.entityLink.findMany({
      where,
      orderBy: { lastSyncedAt: "desc" },
      skip: page * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.entityLink.count({ where }),
    prisma.odooConnection.findFirst({ where: { shopId }, orderBy: { updatedAt: "desc" }, select: { url: true } }),
  ]);

  return { records, total, page, entity, status, locale, shopDomain, odooBaseUrl: connection?.url ?? null };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const linkId = String(form.get("linkId") ?? "");
  const entity = String(form.get("entity") ?? "product");

  if (intent === "sync_one" && linkId) {
    // Enqueue a manual sync for this record
    const link = await prisma.entityLink.findUnique({ where: { id: linkId } });
    if (link && link.shopId === shopId) {
      // Entity-aware direction; worker hydrates full Shopify/Odoo payload before handler.
      const direction = manualDirectionForEntity(link.entityType);
      await enqueueSyncJob({
        shopId,
        entityType: link.entityType,
        entityId: link.shopifyId,
        direction,
        source: "manual",
        payload: { direction, shopifyGid: link.shopifyId, odooId: link.odooId },
        operation: "upsert",
        idempotencyKey: `manual:${shopId}:${link.entityType}:${link.shopifyId}:${Date.now()}`,
      });
      return { ok: true, message: `Sync queued for ${link.entityType} ${link.shopifyId}.` };
    }
    return { ok: false, message: "Record not found." };
  }

  // no delete EntityLink missing → add
  if (intent === "delete_link" && linkId) {
    const link = await prisma.entityLink.findUnique({ where: { id: linkId } });
    if (link && link.shopId === shopId) {
      await prisma.entityLink.delete({ where: { id: linkId } });
      return { ok: true, message: `Unlinked ${link.entityType} ${link.shopifyId}.` };
    }
    return { ok: false, message: "Record not found." };
  }

  if (intent === "sync_all") {
    // Enqueue a manual sync for all records of this entity type
    const links = await prisma.entityLink.findMany({
      where: { shopId, entityType: entity },
      select: { id: true, shopifyId: true, entityType: true, odooId: true },
    });
    // Wave A4: persist + enqueue each (was DB-only createMany).
    const stamp = Date.now();
    for (const l of links) {
      await enqueueSyncJob({
        shopId,
        entityType: l.entityType,
        entityId: l.shopifyId,
        direction: manualDirectionForEntity(l.entityType),
        source: "manual",
        payload: { direction: manualDirectionForEntity(l.entityType), shopifyGid: l.shopifyId, odooId: l.odooId },
        operation: "upsert",
        idempotencyKey: `manual_bulk:${shopId}:${l.entityType}:${l.shopifyId}:${stamp}`,
      });
    }
    return { ok: true, message: `${links.length} ${entity} records queued for sync.` };
  }

  return { ok: false, message: "Unknown intent." };
};

export default function RecordsPage() {
  const { records, total, page, entity, status, locale, shopDomain, odooBaseUrl } = useLoaderData<typeof loader>() as { records: Array<{id:string;shopifyId:string;odooId:string|null;odooModel?:string;status:string;lastSyncedAt:string|null;lastWrittenBy:string|null;entityType:string}>; total:number; page:number; entity:string; status:string; locale: Locale; shopDomain: string; odooBaseUrl: string|null };
  const actionData = useActionData<typeof action>();
  const totalPages = Math.ceil(total / PAGE_SIZE);

  /** F3 deep links: Shopify admin URL for a linked record (best-effort; null when not linkable). */
/** Odoo deep link for a linked record (web client form view). */
function odooDeepLink(odooBaseUrl: string | null, r: { odooId: string | null; odooModel?: string; entityType: string }): string | null {
  if (!odooBaseUrl || !r.odooId || !/^\d+$/.test(r.odooId)) return null;
  const model = r.odooModel ?? "";
  if (!model || model === "unknown") return null;
  const base = odooBaseUrl.replace(/\/$/, "");
  return `${base}/web#id=${r.odooId}&model=${encodeURIComponent(model)}&view_type=form`;
}

function shortShopifyId(shopifyId: string): string {
  const numeric = shopifyId.split("/").pop() ?? shopifyId;
  return numeric || shopifyId;
}

function adminDeepLink(shopDomain: string, entityType: string, shopifyId: string): string | null {
  const numeric = shopifyId.split("/").pop() ?? "";
  if (!/^\d+$/.test(numeric)) return `https://${shopDomain}/admin`;
  const base = `https://${shopDomain}/admin`;
  switch (entityType) {
    case "product": return `${base}/products/${numeric}`;
    case "order": return `${base}/orders/${numeric}`;
    case "customer": return `${base}/customers/${numeric}`;
    case "fulfillment": return `${base}/orders`;
    case "inventory": return `${base}/products`;
    default: return `${base}`;
  }
}

const ENTITIES = ["product", "inventory", "order", "customer", "fulfillment", "refund", "payout", "metafield"];
  const STATUSES = ["", "ok", "pending", "error", "unlinked"];

  return (
    <s-page heading={t("records.title", locale)}>
      <s-banner tone="info" heading="Manual sync">
        Sync loads live Shopify or Odoo data before writing. Orders sync Shopify → Odoo only. Keep the worker running on Status.
      </s-banner>
      {actionData?.ok === true ? (
        <s-banner tone="success">{actionData.message}</s-banner>
      ) : null}
      {actionData?.ok === false ? (
        <s-banner tone="critical">{actionData.message}</s-banner>
      ) : null}

      {/* Entity + status filter */}
      <s-section heading={t("common.filter", locale)}>
        <Form method="get">
          <s-stack direction="inline" gap="base">
            <s-select label="Entity" name="entity" value={entity}>
              {ENTITIES.map((e) => (<s-option key={e} value={e}>{e.charAt(0).toUpperCase() + e.slice(1)}</s-option>))}
            </s-select>
            <s-select label={t("common.status", locale)} name="status" value={status}>
              <s-option value="">{t("common.allStatuses", locale)}</s-option>
              {STATUSES.filter(Boolean).map((s) => (<s-option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</s-option>))}
            </s-select>
            <s-button type="submit" variant="secondary">{t("common.filter", locale)}</s-button>
          </s-stack>
        </Form>
      </s-section>

      {/* Bulk sync action */}
      <s-section>
        <Form method="post" style={{ display: "inline" }}>
          <input type="hidden" name="intent" value="sync_all" />
          <input type="hidden" name="entity" value={entity} />
          <s-button type="submit" variant="secondary">{t("records.syncAll", locale)} ({entity})</s-button>
        </Form>
      </s-section>

      {/* Records table */}
      <s-section heading={`${entity.charAt(0).toUpperCase() + entity.slice(1)} records (${total} total, page ${page + 1}/${Math.max(1, totalPages)})`}>
        {records.length === 0 ? (
          <s-empty-state heading="No linked records yet">
            <s-text slot="subheading">{t("records.noRecords", locale)}</s-text>
            <s-button slot="primary-action" variant="primary" href="/app/connection">Connect Odoo</s-button>
          </s-empty-state>
        ) : (
          <s-table>
                  <s-table-header-row>
              <s-table-header listSlot="primary">Shopify ID</s-table-header><s-table-header>Odoo ID</s-table-header><s-table-header>Status</s-table-header>
              <s-table-header>Last synced</s-table-header><s-table-header>Written by</s-table-header><s-table-header>Actions</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {records.map((r) => (
                <s-table-row key={r.id}>
                  <s-table-cell>{adminDeepLink(shopDomain, entity, r.shopifyId) ? <s-link href={adminDeepLink(shopDomain, entity, r.shopifyId)!} target="_blank">{shortShopifyId(r.shopifyId)}</s-link> : shortShopifyId(r.shopifyId)}</s-table-cell>
                  <s-table-cell>{r.odooId ?? "—"}</s-table-cell>
                  <s-table-cell><s-badge tone={r.status === "ok" ? "success" : r.status === "pending" ? "warning" : r.status === "error" ? "critical" : "neutral"}>{r.status}</s-badge></s-table-cell>
                  <s-table-cell>{r.lastSyncedAt ? new Date(r.lastSyncedAt).toLocaleString() : "Never"}</s-table-cell>
                  <s-table-cell>{r.lastWrittenBy ?? "—"}</s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="sync_one" /><input type="hidden" name="linkId" value={r.id} /><s-button type="submit" variant="secondary">Sync</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_link" /><input type="hidden" name="linkId" value={r.id} /><s-button type="submit" variant="secondary" tone="critical">Unlink</s-button></Form>
                      {odooDeepLink(odooBaseUrl, r) ? <s-link href={odooDeepLink(odooBaseUrl, r)!} target="_blank">Open in Odoo</s-link> : null}
                    </s-stack>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}

        {/* Pagination */}
        <s-stack direction="inline" gap="base">
          {page > 0 ? (
            <Form method="get">
              <input type="hidden" name="entity" value={entity} />
              <input type="hidden" name="status" value={status} />
              <input type="hidden" name="page" value={String(page - 1)} />
              <s-button type="submit" variant="secondary">← Previous</s-button>
            </Form>
          ) : null}
          {page + 1 < totalPages ? (
            <Form method="get">
              <input type="hidden" name="entity" value={entity} />
              <input type="hidden" name="status" value={status} />
              <input type="hidden" name="page" value={String(page + 1)} />
              <s-button type="submit" variant="secondary">Next →</s-button>
            </Form>
          ) : null}
        </s-stack>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

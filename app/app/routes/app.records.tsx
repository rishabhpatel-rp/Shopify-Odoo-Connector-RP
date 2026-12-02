import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

const PAGE_SIZE = 50;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const url = new URL(request.url);
  const entity = url.searchParams.get("entity") ?? "product";
  const status = url.searchParams.get("status") ?? "";
  const page = Math.max(0, Number(url.searchParams.get("page") ?? "0"));

  const where = {
    shopId,
    entityType: entity,
    ...(status ? { status } : {}),
  };

  const [records, total] = await Promise.all([
    prisma.entityLink.findMany({
      where,
      orderBy: { lastSyncedAt: "desc" },
      skip: page * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.entityLink.count({ where }),
  ]);

  return { records, total, page, entity, status };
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
      await prisma.syncJob.create({
        data: {
          shopId,
          entityType: link.entityType,
          entityId: link.shopifyId,
          direction: "odoo_to_shopify",
          status: "pending",
          source: "manual",
          idempotencyKey: `manual:${shopId}:${link.entityType}:${link.shopifyId}:${Date.now()}`,
        },
      });
      return { ok: true, message: `Sync queued for ${link.entityType} ${link.shopifyId}.` };
    }
    return { ok: false, message: "Record not found." };
  }

  if (intent === "sync_all") {
    // Enqueue a manual sync for all records of this entity type
    const links = await prisma.entityLink.findMany({
      where: { shopId, entityType: entity },
      select: { id: true, shopifyId: true, entityType: true },
    });
    await prisma.syncJob.createMany({
      data: links.map((l) => ({
        shopId,
        entityType: l.entityType,
        entityId: l.shopifyId,
        direction: "odoo_to_shopify",
        status: "pending",
        source: "manual",
        idempotencyKey: `manual_bulk:${shopId}:${l.entityType}:${l.shopifyId}:${Date.now()}`,
      })),
      skipDuplicates: true,
    });
    return { ok: true, message: `${links.length} ${entity} records queued for sync.` };
  }

  return { ok: false, message: "Unknown intent." };
};

export default function RecordsPage() {
  const { records, total, page, entity, status } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const totalPages = Math.ceil(total / PAGE_SIZE);

  const ENTITIES = ["product", "inventory", "order", "customer", "fulfillment", "refund", "payout", "metafield"];
  const STATUSES = ["", "ok", "pending", "error", "unlinked"];

  return (
    <s-page heading="Records">
      {actionData?.ok === true ? (
        <s-banner tone="success">{actionData.message}</s-banner>
      ) : null}
      {actionData?.ok === false ? (
        <s-banner tone="critical">{actionData.message}</s-banner>
      ) : null}

      {/* Entity + status filter */}
      <s-section heading="Filter">
        <Form method="get">
          <s-stack direction="inline" gap="base">
            <s-select
              label="Entity"
              name="entity"
              value={entity}
              options={JSON.stringify(ENTITIES.map((e) => ({ label: e.charAt(0).toUpperCase() + e.slice(1), value: e })))}
            />
            <s-select
              label="Status"
              name="status"
              value={status}
              options={JSON.stringify([
                { label: "All statuses", value: "" },
                ...STATUSES.filter(Boolean).map((s) => ({ label: s.charAt(0).toUpperCase() + s.slice(1), value: s })),
              ])}
            />
            <s-button type="submit" variant="secondary">Filter</s-button>
          </s-stack>
        </Form>
      </s-section>

      {/* Bulk sync action */}
      <s-section>
        <Form method="post" style={{ display: "inline" }}>
          <input type="hidden" name="intent" value="sync_all" />
          <input type="hidden" name="entity" value={entity} />
          <s-button type="submit" variant="secondary">Sync all {entity} records now</s-button>
        </Form>
      </s-section>

      {/* Records table */}
      <s-section heading={`${entity.charAt(0).toUpperCase() + entity.slice(1)} records (${total} total, page ${page + 1}/${Math.max(1, totalPages)})`}>
        {records.length === 0 ? (
          <s-paragraph>No {entity} records linked yet. Run a sync to populate.</s-paragraph>
        ) : (
          <s-data-table
            column-content-types={JSON.stringify(["text", "text", "text", "text", "text", "text"])}
            headings={JSON.stringify(["Shopify ID", "Odoo ID", "Status", "Last synced", "Written by", "Action"])}
            rows={JSON.stringify(
              records.map((r) => [
                r.shopifyId,
                r.odooId ?? "—",
                r.status,
                r.lastSyncedAt ? new Date(r.lastSyncedAt).toLocaleString() : "Never",
                r.lastWrittenBy ?? "—",
                r.id, // placeholder — sync action below
              ])
            )}
          />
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

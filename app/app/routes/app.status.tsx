import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;

  // Last sync per entity (most recent completed SyncJob per entityType)
  const lastSyncs = await prisma.syncJob.groupBy({
    by: ["entityType"],
    where: { shopId, status: "completed" },
    _max: { finishedAt: true },
  });

  // Error counts (last 24 h)
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const errorCounts = await prisma.syncJob.groupBy({
    by: ["entityType"],
    where: { shopId, status: "failed", createdAt: { gte: since } },
    _count: { id: true },
  });

  // Pending / running jobs
  const pendingCount = await prisma.syncJob.count({
    where: { shopId, status: { in: ["pending", "running"] } },
  });

  // Odoo connection status
  const connection = await prisma.odooConnection.findFirst({
    where: { shopId },
    orderBy: { updatedAt: "desc" },
    select: { status: true, version: true, adapter: true, lastCheckedAt: true, url: true },
  });

  const errorMap: Record<string, number> = {};
  for (const e of errorCounts) errorMap[e.entityType] = e._count.id;

  const syncMap: Record<string, string | null> = {};
  for (const s of lastSyncs) syncMap[s.entityType] = s._max.finishedAt?.toISOString() ?? null;

  const entities = ["product", "inventory", "order", "customer", "fulfillment", "refund", "payout"];

  return {
    connection,
    pendingCount,
    entities: entities.map((e) => ({
      name: e,
      lastSync: syncMap[e] ?? null,
      errors24h: errorMap[e] ?? 0,
    })),
  };
};

export default function StatusPage() {
  const { connection, pendingCount, entities } = useLoaderData<typeof loader>();

  const connOk = connection?.status === "ok";

  return (
    <s-page heading="Status">
      {/* Odoo connection health */}
      <s-section heading="Odoo connection">
        {connOk ? (
          <s-banner tone="success">
            Connected · Odoo {connection?.version ?? "?"} · {connection?.adapter} · {connection?.url}
            {connection?.lastCheckedAt
              ? ` · checked ${new Date(connection.lastCheckedAt).toLocaleString()}`
              : ""}
          </s-banner>
        ) : (
          <s-banner tone="critical">
            {connection
              ? `Odoo connection error — go to Connection to fix.`
              : "No Odoo connection configured — go to Connection to set up."}
          </s-banner>
        )}
      </s-section>

      {/* Queue depth */}
      <s-section heading="Queue">
        <s-paragraph>
          Pending / running jobs: <strong>{pendingCount}</strong>
        </s-paragraph>
      </s-section>

      {/* Per-entity last sync */}
      <s-section heading="Sync status per entity">
        <s-data-table
          column-content-types={JSON.stringify(["text", "text", "numeric"])}
          headings={JSON.stringify(["Entity", "Last synced", "Errors (24h)"])}
          rows={JSON.stringify(
            entities.map((e) => [
              e.name.charAt(0).toUpperCase() + e.name.slice(1),
              e.lastSync ? new Date(e.lastSync).toLocaleString() : "Never",
              String(e.errors24h),
            ])
          )}
        />
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

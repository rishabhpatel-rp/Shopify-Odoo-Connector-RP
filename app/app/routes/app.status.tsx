import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { resolveLocale, t, type Locale } from "../i18n";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const locale = resolveLocale({ request });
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

  // Pending / running jobs (Postgres app counter).
  const pendingCount = await prisma.syncJob.count({
    where: { shopId, status: { in: ["pending", "running"] } },
  });

  // Actual queue depth (Redis ready + in-flight + delayed when available; falls back to Postgres).
  let redisQueueDepth: number | null = null;
  try {
    const { getSyncQueue } = await import("../webhooks.runtime.server");
    const q = await getSyncQueue();
    redisQueueDepth = await q.size();
  } catch { redisQueueDepth = null; }

  // F3: worker heartbeat last 60s.
  const sinceHeartbeat = new Date(Date.now() - 60 * 1000);
  const workerHeartbeat = await prisma.workerHeartbeat.findMany({
    where: { lastBeatAt: { gte: sinceHeartbeat } },
    orderBy: { lastBeatAt: "desc" },
    take: 10,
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
    locale,
    connection,
    pendingCount,
    queueDepth: pendingCount,
    redisQueueDepth,
    workerHeartbeat: workerHeartbeat.map((w) => ({ workerId: w.workerId, status: w.status, lastBeatAt: w.lastBeatAt.toISOString() })),
    entities: entities.map((e) => ({
      name: e,
      lastSync: syncMap[e] ?? null,
      errors24h: errorMap[e] ?? 0,
    })),
  };
};

/** Manual refresh + start worker. */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  void session;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  if (intent === "start_worker") {
    // best-effort: spawn the worker process detached; never blocks the app server
    const { spawn } = await import("node:child_process");
    const cwd = new URL("../../..", import.meta.url).pathname; // repo root
    const child = spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["tsx", "scripts/worker.ts"], { cwd, detached: true, stdio: "ignore", env: process.env });
    child.unref();
    return { ok: true, message: `Worker spawn requested (pid ${child.pid ?? "?"}).` };
  }
  return { ok: true, message: "ok" };
};

export default function StatusPage() {
  type ConnectionSummary = { status: string; version: string | null; adapter: string | null; url: string; lastCheckedAt: string | null } | null;
  const { connection, queueDepth, redisQueueDepth, workerHeartbeat, entities, pendingCount: _pendingCount, locale } = useLoaderData<typeof loader>() as { connection: ConnectionSummary; queueDepth: number; redisQueueDepth: number|null; workerHeartbeat: Array<{workerId:string;status:string;lastBeatAt:string}>; entities: Array<{name:string;lastSync:string|null;errors24h:number}>; pendingCount: number; locale: Locale };

  const connOk = connection?.status === "ok";
  const workerActive = workerHeartbeat.length > 0;
  const errors24h = entities.reduce((sum, e) => sum + e.errors24h, 0);
  const overallHealth = connOk && workerActive && errors24h === 0 ? "Healthy" : connOk || workerActive ? "Needs review" : "Stopped";

  return (
    <s-page heading={t("status.title", locale)}>
      <s-badge slot="accessory" tone={overallHealth === "Healthy" ? "success" : overallHealth === "Needs review" ? "warning" : "critical"}>{overallHealth}</s-badge>
      <s-button slot="secondary-actions" variant="secondary" href="/app/audit">Run audit</s-button>
      <s-button slot="secondary-actions" variant="secondary" href="/app/conflicts">Conflicts</s-button>
      <s-section>
        <s-stack direction="inline" gap="base">
          <Form method="post"><input type="hidden" name="intent" value="refresh" /><s-button type="submit" variant="secondary">Refresh</s-button></Form>
          <Form method="post"><input type="hidden" name="intent" value="start_worker" /><s-button type="submit" variant="secondary">Start worker</s-button></Form>
          <s-link href="/app/logs">View logs</s-link>
        </s-stack>
      </s-section>
      {/* Odoo connection health */}
      <s-section heading={t("status.connection", locale)}>
        {connOk ? (
          <s-banner tone="success">
            {t("status.connected", locale)} · Odoo {connection?.version ?? "?"} · {connection?.adapter} · {connection?.url}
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
      <s-section heading={t("status.queue", locale)}>
        {!workerActive ? (
          <s-banner tone="critical" heading="Worker stopped">
            Pending jobs will not drain. Click Start worker above, or run <s-text>npx tsx scripts/worker.ts</s-text> from the repo root (requires Redis).
          </s-banner>
        ) : null}
        {errors24h > 0 ? (
          <s-banner tone="warning" heading="Recent failures">
            {errors24h} failed jobs in the last 24h. <s-link href="/app/logs?level=error&time=24h">Open error logs</s-link>
          </s-banner>
        ) : null}
        <s-paragraph>Jobs pending in app DB: <strong>{queueDepth}</strong> (pending + running)</s-paragraph>
        {redisQueueDepth != null ? <s-paragraph>Redis queue depth: <strong>{redisQueueDepth}</strong> (ready + in-flight + delayed)</s-paragraph> : null}
        <s-paragraph>Worker: <s-badge tone={workerActive ? "success" : "critical"}>{workerActive ? "Active" : "Stopped"}</s-badge></s-paragraph>
        <s-paragraph color="subdued">{workerActive ? workerHeartbeat.map((w) => `worker ${w.workerId}; status ${w.status}; last check ${w.lastBeatAt}`).join(", ") : t("status.noWorker", locale)}</s-paragraph>
      </s-section>

      {/* Per-entity last sync */}
      <s-section heading={t("status.perEntity", locale)}>
        <s-table>
          <s-table-header-row><s-table-header listSlot="primary">{t("common.entity", locale)}</s-table-header><s-table-header>{t("status.lastSynced", locale)}</s-table-header><s-table-header>{t("status.errors24h", locale)}</s-table-header></s-table-header-row>
          <s-table-body>
            {entities.map((e) => (
              <s-table-row key={e.name}>
                <s-table-cell>{e.name.charAt(0).toUpperCase() + e.name.slice(1)}</s-table-cell>
                <s-table-cell>{e.lastSync ? new Date(e.lastSync).toLocaleString() : "—"}</s-table-cell>
                <s-table-cell>{String(e.errors24h)}</s-table-cell>
              </s-table-row>
            ))}
          </s-table-body>
        </s-table>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

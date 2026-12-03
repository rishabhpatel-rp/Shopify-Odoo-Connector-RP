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
  const url = new URL(request.url);
  const entity = url.searchParams.get("entity") ?? "";
  const level = url.searchParams.get("level") ?? "";
  const time = url.searchParams.get("time") ?? "";
  const page = Math.max(0, Number(url.searchParams.get("page") ?? "0"));
  const now = Date.now();
  const since = time === "1h" ? new Date(now - 60 * 60 * 1000) : time === "24h" ? new Date(now - 24 * 60 * 60 * 1000) : time === "7d" ? new Date(now - 7 * 24 * 60 * 60 * 1000) : null;

  const where = {
    shopId,
    ...(entity ? { entity } : {}),
    ...(level ? { level: level as "info" | "warn" | "error" } : {}),
    ...(since ? { createdAt: { gte: since } } : {}),
  };

  const [logs, total] = await Promise.all([
    prisma.syncLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: page * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, createdAt: true, level: true, entity: true, entityId: true, message: true, code: true },
    }),
    prisma.syncLog.count({ where }),
  ]);

  // Dead-letter / failed jobs eligible for retry
  const deadLetterJobs = await prisma.syncJob.findMany({
    where: { shopId, status: "dead_letter" },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { id: true, entityType: true, entityId: true, createdAt: true, error: true, attempts: true },
  });

  return { logs, total, page, entity, level, time, deadLetterJobs, locale };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const jobId = String(form.get("jobId") ?? "");

  if (intent === "retry" && jobId) {
    // Wave A4.2: reset + re-enqueue failed job payload (was DB-only).
    const job = await prisma.syncJob.findFirst({ where: { id: jobId, shopId } });
    if (!job) return { ok: false, message: "Job not found." };
    await prisma.syncJob.update({ where: { id: jobId }, data: { status: "pending", attempts: 0, error: null } });
    const direction = manualDirectionForEntity(job.entityType);
    const basePayload = (job.payload && typeof job.payload === "object" ? job.payload as Record<string, unknown> : {});
    await enqueueSyncJob({
      shopId, entityType: job.entityType, entityId: job.entityId, direction, source: "manual",
      payload: { ...basePayload, direction, shopifyGid: job.entityId },
      operation: "retry", idempotencyKey: `retry:${jobId}:${Date.now()}`,
    });
    return { ok: true, message: `Job ${jobId} re-queued.` };
  }

  if (intent === "retry_all") {
    // F3: filters + retry calls enqueueSyncJob (not DB-only).
    const jobs = await prisma.syncJob.findMany({ where: { shopId, status: "dead_letter" }, take: 100 });
    await prisma.syncJob.updateMany({ where: { shopId, status: "dead_letter" }, data: { status: "pending", attempts: 0 } });
    const stamp = Date.now();
    for (const job of jobs) {
      const direction = manualDirectionForEntity(job.entityType);
      const basePayload = (job.payload && typeof job.payload === "object" ? job.payload as Record<string, unknown> : {});
      await enqueueSyncJob({
        shopId, entityType: job.entityType, entityId: job.entityId, direction, source: "manual",
        payload: { ...basePayload, direction, shopifyGid: job.entityId },
        operation: "retry", idempotencyKey: `retry_all:${job.id}:${stamp}`,
      });
    }
    return { ok: true, message: `${jobs.length} dead-letter jobs re-queued.` };
  }

  return { ok: false, message: "Unknown intent." };
};

export default function LogsPage() {
  const { logs, total, page, entity, level, time, deadLetterJobs, locale } = useLoaderData<typeof loader>() as unknown as { logs: Array<{id:string;createdAt:string;level:string;entity:string|null;entityId:string|null;message:string;code:string|null}>; total:number; page:number; entity:string; level:string; time:string; deadLetterJobs: Array<{id:string;entityType:string;entityId:string;createdAt:string;error:string|null;attempts:number}>; locale: Locale };
  const actionData = useActionData<typeof action>();
  const totalPages = Math.ceil(total / PAGE_SIZE);


  return (
    <s-page heading={t("logs.title", locale)}>
      <s-button slot="secondary-actions" variant="secondary" href="/app/reports">Export CSV</s-button>
      <s-button slot="secondary-actions" variant="secondary" href="/app/conflicts">Conflicts</s-button>
      {actionData?.ok === true ? (
        <s-banner tone="success">{actionData.message}</s-banner>
      ) : null}

      {/* Dead-letter retry panel */}
      {deadLetterJobs.length > 0 ? (
        <s-section heading={`Dead-letter jobs (${deadLetterJobs.length})`} subheading="These jobs exhausted all retries. Review and re-queue.">
          <Form method="post" style={{ display: "inline" }}>
            <input type="hidden" name="intent" value="retry_all" />
            <s-button type="submit" variant="secondary">{t("logs.requeueAll", locale)}</s-button>
          </Form>
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Entity</s-table-header><s-table-header>ID</s-table-header><s-table-header>Created</s-table-header><s-table-header>Attempts</s-table-header><s-table-header>Action</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {deadLetterJobs.map((j) => (
                <s-table-row key={j.id}>
                  <s-table-cell>{j.entityType}</s-table-cell>
                  <s-table-cell>{j.entityId}</s-table-cell>
                  <s-table-cell>{new Date(j.createdAt).toLocaleString()}</s-table-cell>
                  <s-table-cell>{String(j.attempts)}</s-table-cell>
                  <s-table-cell>
                    <Form method="post" style={{ display: "inline" }}>
                      <input type="hidden" name="intent" value="retry" />
                      <input type="hidden" name="jobId" value={j.id} />
                      <s-button type="submit" variant="secondary">Retry</s-button>
                    </Form>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        </s-section>
      ) : null}

      {/* Filters */}
      <s-section heading={t("logs.filter", locale)}>
        <Form method="get">
          <s-stack direction="inline" gap="base">
            <s-select label={t("common.entity", locale)} name="entity" value={entity}>
              <s-option value="">All entities</s-option>
              {["product", "inventory", "order", "customer", "fulfillment", "refund", "payout", "metafield", "crm"].map((e) => (
                <s-option key={e} value={e}>{e.charAt(0).toUpperCase() + e.slice(1)}</s-option>
              ))}
            </s-select>
            <s-select label={t("common.level", locale)} name="level" value={level}>
              <s-option value="">All levels</s-option>
              <s-option value="error">Error</s-option>
              <s-option value="warn">Warning</s-option>
              <s-option value="info">Info</s-option>
            </s-select>
            <s-select label="Time range" name="time" value={time}>
              <s-option value="">All time</s-option>
              <s-option value="1h">Last 1h</s-option>
              <s-option value="24h">Last 24h</s-option>
              <s-option value="7d">Last 7d</s-option>
            </s-select>
            <s-button type="submit" variant="secondary">{t("common.filter", locale)}</s-button>
          </s-stack>
        </Form>
      </s-section>

      {/* Log table */}
      <s-section heading={`Logs (${total} total, page ${page + 1}/${Math.max(1, totalPages)})`}>
        {logs.length === 0 ? (
          <s-empty-state heading="No logs found">
            <s-text slot="subheading">No logs match the selected filters.</s-text>
            <s-button slot="primary-action" variant="primary" href="/app/logs">Clear filters</s-button>
          </s-empty-state>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Time</s-table-header><s-table-header>Level</s-table-header><s-table-header>Entity</s-table-header><s-table-header>Entity ID</s-table-header><s-table-header>Message</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {logs.map((l) => (
                <s-table-row key={l.id}>
                  <s-table-cell>{new Date(l.createdAt).toLocaleString()}</s-table-cell>
                  <s-table-cell><s-badge tone={l.level === "error" ? "critical" : l.level === "warn" ? "warning" : "neutral"}>{l.level}</s-badge></s-table-cell>
                  <s-table-cell>{l.entity ?? ""}</s-table-cell>
                  <s-table-cell>{l.entityId ?? ""}</s-table-cell>
                  <s-table-cell>
                    <details>
                      <summary title={l.message}>{l.message.length > 120 ? `${l.message.slice(0, 120)}…` : l.message}</summary>
                      <pre style={{ whiteSpace: "pre-wrap", margin: 0 }}>{l.message}{l.code ? `\ncode=${l.code}` : ""}</pre>
                    </details>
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
              <input type="hidden" name="level" value={level} />
              <input type="hidden" name="time" value={time} />
              <input type="hidden" name="page" value={String(page - 1)} />
              <s-button type="submit" variant="secondary">← Previous</s-button>
            </Form>
          ) : null}
          {page + 1 < totalPages ? (
            <Form method="get">
              <input type="hidden" name="entity" value={entity} />
              <input type="hidden" name="level" value={level} />
              <input type="hidden" name="time" value={time} />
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

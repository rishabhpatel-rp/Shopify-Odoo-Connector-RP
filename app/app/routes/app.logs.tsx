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
  const entity = url.searchParams.get("entity") ?? "";
  const level = url.searchParams.get("level") ?? "";
  const page = Math.max(0, Number(url.searchParams.get("page") ?? "0"));

  const where = {
    shopId,
    ...(entity ? { entity } : {}),
    ...(level ? { level } : {}),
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

  return { logs, total, page, entity, level, deadLetterJobs };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const jobId = String(form.get("jobId") ?? "");

  if (intent === "retry" && jobId) {
    // Reset dead-letter job back to pending so the worker picks it up
    await prisma.syncJob.update({
      where: { id: jobId, shopId },
      data: { status: "pending", attempts: 0, error: null },
    });
    return { ok: true, message: `Job ${jobId} re-queued.` };
  }

  if (intent === "retry_all") {
    await prisma.syncJob.updateMany({
      where: { shopId, status: "dead_letter" },
      data: { status: "pending", attempts: 0 },
    });
    return { ok: true, message: "All dead-letter jobs re-queued." };
  }

  return { ok: false, message: "Unknown intent." };
};

export default function LogsPage() {
  const { logs, total, page, entity, level, deadLetterJobs } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  const totalPages = Math.ceil(total / PAGE_SIZE);


  return (
    <s-page heading="Sync logs">
      {actionData?.ok === true ? (
        <s-banner tone="success">{actionData.message}</s-banner>
      ) : null}

      {/* Dead-letter retry panel */}
      {deadLetterJobs.length > 0 ? (
        <s-section heading={`Dead-letter jobs (${deadLetterJobs.length})`}>
          <s-paragraph>These jobs exhausted all retries. Review and re-queue or discard.</s-paragraph>
          <Form method="post" style={{ display: "inline" }}>
            <input type="hidden" name="intent" value="retry_all" />
            <s-button type="submit" variant="secondary">Re-queue all</s-button>
          </Form>
          <s-data-table
            column-content-types={JSON.stringify(["text", "text", "text", "numeric", "text"])}
            headings={JSON.stringify(["Entity", "ID", "Created", "Attempts", "Action"])}
            rows={JSON.stringify(
              deadLetterJobs.map((j) => [
                j.entityType,
                j.entityId,
                new Date(j.createdAt).toLocaleString(),
                String(j.attempts),
                `<form method="post" style="display:inline"><input type="hidden" name="intent" value="retry"><input type="hidden" name="jobId" value="${j.id}"><button type="submit">Retry</button></form>`,
              ])
            )}
          />
        </s-section>
      ) : null}

      {/* Filters */}
      <s-section heading="Filter logs">
        <Form method="get">
          <s-stack direction="inline" gap="base">
            <s-select
              label="Entity"
              name="entity"
              value={entity}
              options={JSON.stringify([
                { label: "All entities", value: "" },
                ...["product", "inventory", "order", "customer", "fulfillment", "refund", "payout", "metafield", "crm"].map((e) => ({ label: e.charAt(0).toUpperCase() + e.slice(1), value: e })),
              ])}
            />
            <s-select
              label="Level"
              name="level"
              value={level}
              options={JSON.stringify([
                { label: "All levels", value: "" },
                { label: "Error", value: "error" },
                { label: "Warning", value: "warn" },
                { label: "Info", value: "info" },
              ])}
            />
            <s-button type="submit" variant="secondary">Filter</s-button>
          </s-stack>
        </Form>
      </s-section>

      {/* Log table */}
      <s-section heading={`Logs (${total} total, page ${page + 1}/${Math.max(1, totalPages)})`}>
        {logs.length === 0 ? (
          <s-paragraph>No logs found for the selected filters.</s-paragraph>
        ) : (
          <s-data-table
            column-content-types={JSON.stringify(["text", "text", "text", "text", "text"])}
            headings={JSON.stringify(["Time", "Level", "Entity", "Entity ID", "Message"])}
            rows={JSON.stringify(
              logs.map((l) => [
                new Date(l.createdAt).toLocaleString(),
                l.level.toUpperCase(),
                l.entity ?? "",
                l.entityId ?? "",
                l.message.slice(0, 120),
              ])
            )}
          />
        )}

        {/* Pagination */}
        <s-stack direction="inline" gap="base">
          {page > 0 ? (
            <Form method="get">
              <input type="hidden" name="entity" value={entity} />
              <input type="hidden" name="level" value={level} />
              <input type="hidden" name="page" value={String(page - 1)} />
              <s-button type="submit" variant="secondary">← Previous</s-button>
            </Form>
          ) : null}
          {page + 1 < totalPages ? (
            <Form method="get">
              <input type="hidden" name="entity" value={entity} />
              <input type="hidden" name="level" value={level} />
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

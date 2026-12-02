import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;

  // Last 5 audit runs
  const runs = await prisma.auditRun.findMany({
    where: { shopId },
    orderBy: { createdAt: "desc" },
    take: 5,
  });

  return { runs };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  if (intent === "start_audit") {
    // Create a new audit run record; the worker will pick it up
    const run = await prisma.auditRun.create({
      data: {
        shopId,
        mode: "read_only",
        status: "pending",
        summary: {},
        findings: [],
      },
    });
    // Enqueue as a special sync job
    await prisma.syncJob.create({
      data: {
        shopId,
        entityType: "audit",
        entityId: run.id,
        direction: "read_only",
        status: "pending",
        source: "manual",
        idempotencyKey: `audit:${shopId}:${run.id}`,
      },
    });
    return { ok: true, message: `Audit run ${run.id} started (read-only — no data will be written).` };
  }

  return { ok: false, message: "Unknown intent." };
};

type AuditFinding = {
  type: string;
  entity?: string;
  message: string;
  severity: "error" | "warning" | "info";
};

export default function AuditPage() {
  const { runs } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <s-page heading="Audit — read-only first-sync review">
      <s-section heading="About the audit">
        <s-paragraph>
          The audit reads both Shopify and Odoo without writing anything. It checks for:
          unmatched products, missing tax or journal mappings, SKU duplicates, price/stock discrepancies,
          unsupported variant counts, missing Odoo modules, and partner duplicates.
          Run it before enabling live sync for the first time.
        </s-paragraph>
        {actionData?.ok === true ? (
          <s-banner tone="success">{actionData.message}</s-banner>
        ) : null}
        {actionData?.ok === false ? (
          <s-banner tone="critical">{actionData.message}</s-banner>
        ) : null}
        <Form method="post">
          <input type="hidden" name="intent" value="start_audit" />
          <s-button type="submit" variant="primary">Start read-only audit</s-button>
        </Form>
      </s-section>

      {/* Previous audit runs */}
      {runs.length === 0 ? (
        <s-section heading="No audit runs yet">
          <s-paragraph>Click "Start read-only audit" above to run your first audit.</s-paragraph>
        </s-section>
      ) : (
        runs.map((run) => {
          const findings = Array.isArray(run.findings)
            ? (run.findings as unknown as AuditFinding[])
            : [];
          const summary = run.summary as Record<string, unknown>;

          return (
            <s-section key={run.id} heading={`Audit ${run.id.slice(0, 8)} · ${run.status} · ${new Date(run.createdAt).toLocaleString()}`}>
              {run.status === "pending" || run.status === "running" ? (
                <s-banner tone="info">Audit is {run.status}… refresh to check progress.</s-banner>
              ) : null}
              {run.status === "completed" ? (
                <s-banner tone="success">
                  Audit complete. Findings: {findings.length}.
                  {summary["productCount"] != null ? ` Products checked: ${String(summary["productCount"])}.` : ""}
                  {summary["orderCount"] != null ? ` Orders checked: ${String(summary["orderCount"])}.` : ""}
                </s-banner>
              ) : null}
              {run.status === "failed" ? (
                <s-banner tone="critical">Audit failed. Check Logs for details.</s-banner>
              ) : null}

              {findings.length > 0 ? (
                <s-data-table
                  column-content-types={JSON.stringify(["text", "text", "text", "text"])}
                  headings={JSON.stringify(["Severity", "Entity", "Type", "Message"])}
                  rows={JSON.stringify(
                    findings.map((f) => [
                      f.severity.toUpperCase(),
                      f.entity ?? "—",
                      f.type,
                      f.message.slice(0, 150),
                    ])
                  )}
                />
              ) : run.status === "completed" ? (
                <s-paragraph>No issues found — ready to enable sync.</s-paragraph>
              ) : null}
            </s-section>
          );
        })
      )}
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

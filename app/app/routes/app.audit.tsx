import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRevalidator, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { enqueueSyncJob } from "../persistence.server";
import { useEffect } from "react";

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
    // Wave A4.3: enqueue audit job (entityType "audit"; worker → AuditRunner read-only). Was DB-only.
    await enqueueSyncJob({
      shopId,
      entityType: "audit",
      entityId: run.id,
      direction: "read_only",
      source: "manual",
      payload: { type: "audit", runId: run.id, mode: "read_only" },
      idempotencyKey: `audit:${shopId}:${run.id}`,
    });
    return { ok: true, message: `Audit run ${run.id} started (read-only — no data will be written).` };
  }

  // cancel a pending/running audit
  if (intent === "cancel_audit") {
    const runId = String(form.get("runId") ?? "");
    const run = await prisma.auditRun.findFirst({ where: { id: runId, shopId } });
    if (!run) return { ok: false, message: "Audit run not found." };
    if (run.status === "pending" || run.status === "running") {
      await prisma.auditRun.update({ where: { id: runId }, data: { status: "cancelled" } });
    }
    return { ok: true, message: `Audit ${runId} cancelled.` };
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
  const revalidator = useRevalidator();
  const running = runs.some((r) => r.status === "pending" || r.status === "running");
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => { if (revalidator.state === "idle") revalidator.revalidate(); }, 3000);
    return () => clearInterval(id);
  }, [running, revalidator]);

  return (
    <s-page heading="Audit — read-only first-sync review">
      <s-button slot="secondary-actions" variant="secondary" href="/app/reports.csv?type=conflicts">Download findings CSV</s-button>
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
          <s-empty-state heading="No audit runs yet">
            <s-text slot="subheading">Run a read-only audit before enabling live sync.</s-text>
          </s-empty-state>
        </s-section>
      ) : (
        runs.map((run) => {
          const findings = Array.isArray(run.findings)
            ? (run.findings as unknown as AuditFinding[])
            : [];
          const summary = run.summary as Record<string, unknown>;

          return (
            <s-section key={run.id} heading={`Audit ${run.id.slice(0, 8)} · ${run.status}`}>
              {run.status === "pending" || run.status === "running" ? (
                <>
                  <s-banner tone="info">Audit is {run.status}… refresh to check progress.</s-banner>
                  <Form method="post" style={{ display: "inline" }}><input type="hidden" name="intent" value="cancel_audit" /><input type="hidden" name="runId" value={run.id} /><s-button type="submit" variant="secondary">Cancel audit</s-button></Form>
                </>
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
                <>
                  <s-paragraph><s-link href={`/app/reports.csv?type=audit-findings&runId=${run.id}`}>Export findings CSV</s-link></s-paragraph>
                  <s-table>
                  <s-table-header-row><s-table-header listSlot="primary">Severity</s-table-header><s-table-header>Entity</s-table-header><s-table-header>Type</s-table-header><s-table-header>Message</s-table-header></s-table-header-row>
                  <s-table-body>
                    {findings.map((f, index) => (
                      <s-table-row key={`${run.id}-${index}`}>
                        <s-table-cell><s-badge tone={f.severity === "error" ? "critical" : f.severity === "warning" ? "warning" : "neutral"}>{f.severity}</s-badge></s-table-cell>
                        <s-table-cell>{f.entity ?? "—"}</s-table-cell>
                        <s-table-cell>{f.type}</s-table-cell>
                        <s-table-cell>{f.message.slice(0, 150)}</s-table-cell>
                      </s-table-row>
                    ))}
                  </s-table-body>
                </s-table>
                </>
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

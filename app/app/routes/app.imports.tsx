import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRevalidator, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { enqueueSyncJob } from "../persistence.server";
import { resolveLocale, t, type Locale } from "../i18n";
import { useEffect, useState } from "react";

/** R10 + R12 + Wave E6: /app/imports — resumable historical import (ImportRun). */
const IMPORT_ENTITIES = ["product", "order", "customer"] as const;

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const locale = resolveLocale({ request });
  const runs = await prisma.importRun.findMany({ where: { shopId }, orderBy: { updatedAt: "desc" }, take: 100 });
  const jobs = await prisma.syncJob.findMany({
    where: { shopId, source: { in: ["manual", "schedule", "reconciliation"] }, entityType: "import" },
    orderBy: { createdAt: "desc" },
    take: 50,
  });
  // read_all_orders scope check for order imports >60d
  const scope = (session as { scope?: string }).scope ?? "";
  const hasReadAllOrders = scope.split(/[,\s]+/).includes("read_all_orders");
  return { runs, jobs, locale, hasReadAllOrders };
};

type ImportActionResult = { ok: boolean; message: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ImportActionResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const runId = String(form.get("runId") ?? "");

  // ---- start a new historical import (schedule job processed by worker) ----
  if (intent === "start") {
    const entity = String(form.get("entity") ?? "product");
    if (!(IMPORT_ENTITIES as readonly string[]).includes(entity)) return { ok: false, message: "Unknown entity." };
    const since = String(form.get("since") ?? "").trim();
    const readAllOrders = form.get("read_all_orders") === "on" || form.get("read_all_orders") === "true";
    // read_all_orders scope UI enforcement: only honor if Shopify granted the scope.
    const scope = ((await authenticate.admin(request)).session as { scope?: string }).scope ?? "";
    const hasReadAllOrders = scope.split(/[,\s]+/).includes("read_all_orders");
    const effectiveReadAll = readAllOrders && hasReadAllOrders;
    const range: Record<string, unknown> = {};
    if (since) range["since"] = since;
    range["readAllOrders"] = entity === "order" ? effectiveReadAll : false;
    range["note"] = range["readAllOrders"]
      ? "read_all_orders scope required (>60d history) — only after Shopify approval."
      : "orders ≤60 days with read_orders; >60d needs read_all_orders + approval.";

    const run = await prisma.importRun.create({
      data: { shopId, entity, range: range as object, status: "pending", progress: { processed: 0, applied: 0, skipped: 0, failed: 0, appliedIds: [], errors: [] }, cursor: null },
    });
    await enqueueSyncJob({
      shopId,
      entityType: "import",
      entityId: run.id,
      direction: "shopify_to_odoo",
      source: "schedule",
      payload: { runId: run.id, mode: "start" },
      operation: "import",
      idempotencyKey: `import:${shopId}:${run.id}:start`,
    });
    return { ok: true, message: `Import ${entity} started (${run.id}). Worker processes schedule jobs; resumable checkpointing.` };
  }

  // ---- pause ----
  if (intent === "pause" && runId) {
    const run = await prisma.importRun.findFirst({ where: { id: runId, shopId } });
    if (!run) return { ok: false, message: "Import run not found." };
    if (run.status === "running" || run.status === "pending") {
      await prisma.importRun.update({ where: { id: runId }, data: { status: "paused" } });
    }
    return { ok: true, message: `Import ${runId} paused. Resume to continue from checkpoint.` };
  }

  // ---- resume (re-enqueue schedule job; continues from persisted cursor/progress) ----
  if (intent === "resume" && runId) {
    const run = await prisma.importRun.findFirst({ where: { id: runId, shopId } });
    if (!run) return { ok: false, message: "Import run not found." };
    if (run.status === "cancelled" || run.status === "completed") return { ok: false, message: `Cannot resume a ${run.status} import.` };
    await prisma.importRun.update({ where: { id: runId }, data: { status: "running" } });
    await enqueueSyncJob({
      shopId,
      entityType: "import",
      entityId: runId,
      direction: "shopify_to_odoo",
      source: "schedule",
      payload: { runId, mode: "resume" },
      operation: "import",
      idempotencyKey: `import:${shopId}:${runId}:resume:${Date.now()}`,
    });
    return { ok: true, message: `Import ${runId} resumed from checkpoint.` };
  }

  // ---- cancel ----
  if (intent === "cancel" && runId) {
    const run = await prisma.importRun.findFirst({ where: { id: runId, shopId } });
    if (!run) return { ok: false, message: "Import run not found." };
    if (run.status !== "completed" && run.status !== "cancelled") {
      await prisma.importRun.update({ where: { id: runId }, data: { status: "cancelled" } });
    }
    return { ok: true, message: `Import ${runId} cancelled.` };
  }

  return { ok: false, message: "Unknown intent." };
};

function badgeTone(status: string): string {
  if (status === "completed") return "success";
  if (status === "failed" || status === "cancelled") return "critical";
  if (status === "paused" || status === "pending") return "warning";
  return "neutral";
}

export default function Imports() {
  const { runs, jobs, locale, hasReadAllOrders } = useLoaderData<typeof loader>() as { runs: Awaited<ReturnType<typeof loader>>["runs"]; jobs: Awaited<ReturnType<typeof loader>>["jobs"]; locale: Locale; hasReadAllOrders: boolean };
  const actionData = useActionData<typeof action>();
  const revalidator = useRevalidator();
  const [entity, setEntity] = useState<(typeof IMPORT_ENTITIES)[number]>("product");
  // auto-refresh while any import is active
  const anyActive = runs.some((r) => r.status === "running" || r.status === "pending");
  useEffect(() => {
    if (!anyActive) return;
    const id = setInterval(() => { if (revalidator.state === "idle") revalidator.revalidate(); }, 5000);
    return () => clearInterval(id);
  }, [anyActive, revalidator]);
  return (
    <s-page heading={t("imports.title", locale)}>
      {actionData ? <s-banner tone={actionData.ok ? "success" : "critical"}>{actionData.message}</s-banner> : null}

      <s-section heading={t("imports.start", locale)}>
        <Form method="post">
          <input type="hidden" name="intent" value="start" />
          <s-stack direction="block" gap="base">
            <s-select label="Entity" name="entity" value={entity} onChange={(e) => setEntity(((e.target as HTMLSelectElement).value as (typeof IMPORT_ENTITIES)[number]) ?? "product")}>
              {IMPORT_ENTITIES.map((e) => (<s-option key={e} value={e}>{e.charAt(0).toUpperCase() + e.slice(1)}</s-option>))}
            </s-select>
            <s-date-field label="Since (optional)" name="since" />
            <s-checkbox label="Read orders older than 60 days (requires Shopify approval)" name="read_all_orders" disabled={entity !== "order" || !hasReadAllOrders} />
            {entity === "order" && !hasReadAllOrders ? <s-banner tone="warning">Orders older than 60 days require Shopify approval; only recent orders will sync.</s-banner> : null}
            <s-button type="submit" variant="primary">{t("imports.startImport", locale)}</s-button>
          </s-stack>
        </Form>
        <s-paragraph>
          Historical import uses Shopify Bulk Operations JSONL for products/orders/customers with a resumable
          <code>ImportRun</code> checkpoint (cursor + progress). Worker processes <code>schedule</code> jobs.
          Orders older than 60 days require Shopify approval.
        </s-paragraph>
      </s-section>

      <s-section heading={t("imports.runs", locale)}>
        {runs.length === 0 ? <s-paragraph>{t("imports.noRuns", locale)}</s-paragraph> : null}
        {runs.map((r) => {
          const p = (r.progress && typeof r.progress === "object" && !Array.isArray(r.progress) ? r.progress : {}) as { processed?: number; applied?: number; failed?: number; skipped?: number };
          return (
            <s-box key={r.id} padding="base" border="base" borderRadius="base">
              <s-stack direction="inline" gap="base" alignItems="center">
                <s-badge tone={badgeTone(r.status) as never}>{r.status}</s-badge>
                <s-text>{r.entity}</s-text>
                <s-text color="subdued">{r.id}</s-text>
                <s-text>processed {p.processed ?? 0} · applied {p.applied ?? 0} · failed {p.failed ?? 0} · skipped {p.skipped ?? 0}</s-text>
                <progress value={p.processed ?? 0} max={Math.max(p.processed ?? 0, p.applied ?? 0, p.failed ?? 0, p.skipped ?? 0, 1)} style={{ width: "100%" }} />
                {r.cursor ? <s-text color="subdued">cursor {r.cursor}</s-text> : null}
              </s-stack>
              <s-stack direction="inline" gap="base">
                {(r.status === "running" || r.status === "pending") ? (
                  <Form method="post"><input type="hidden" name="intent" value="pause" /><input type="hidden" name="runId" value={r.id} /><s-button type="submit" variant="secondary">{t("common.pause", locale)}</s-button></Form>
                ) : null}
                {(r.status === "paused" || r.status === "failed") ? (
                  <Form method="post"><input type="hidden" name="intent" value="resume" /><input type="hidden" name="runId" value={r.id} /><s-button type="submit" variant="secondary">{t("common.resume", locale)}</s-button></Form>
                ) : null}
                {(r.status !== "completed" && r.status !== "cancelled") ? (
                  <Form method="post"><input type="hidden" name="intent" value="cancel" /><input type="hidden" name="runId" value={r.id} /><s-button type="submit" variant="secondary">{t("common.cancel", locale)}</s-button></Form>
                ) : null}
              </s-stack>
            </s-box>
          );
        })}
      </s-section>

      <s-section heading={t("imports.scheduleJobs", locale)}>
        {jobs.length === 0 ? <s-paragraph>{t("imports.noJobs", locale)}</s-paragraph> : null}
        {jobs.map((j) => (<s-paragraph key={j.id}>{j.entityId} · {j.status} · {j.source}</s-paragraph>))}
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

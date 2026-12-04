import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useLoaderData, useRevalidator, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { enqueueSyncJob } from "../persistence.server";
import { resolveLocale, t } from "../i18n";
import { useEffect } from "react";
import { manualDirectionForEntity } from "@shopify-odoo/sync";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const locale = resolveLocale({ request });
  const shopId = session.shop;
  const res = await admin.graphql(
    `#graphql
    query OdooConnectorShop {
      shop { name myshopifyDomain plan { publicDisplayName partnerDevelopment shopifyPlus } }
    }`,
  );
  const json = (await res.json()) as { data?: { shop?: { name?: string; myshopifyDomain?: string; plan?: { publicDisplayName?: string; partnerDevelopment?: boolean; shopifyPlus?: boolean } } } };

  const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const sinceHeartbeat = new Date(Date.now() - 60 * 1000);
  const [connection, pendingJobs, failedJobsLast24h, links, taxMapped, auditRun, webhookCount, recentErrors, workerHeartbeat] = await Promise.all([
    prisma.odooConnection.findFirst({ where: { shopId }, orderBy: { updatedAt: "desc" } }),
    prisma.syncJob.count({ where: { shopId, status: "pending" } }),
    prisma.syncJob.count({ where: { shopId, status: { in: ["failed", "dead_letter"] }, updatedAt: { gte: since } } }),
    prisma.entityLink.groupBy({ by: ["entityType"], where: { shopId }, _count: { _all: true } }),
    prisma.taxMapping.count({ where: { shopId, enabled: true } }),
    prisma.auditRun.count({ where: { shopId } }),
    prisma.webhookEvent.count({ where: { shopId, receivedAt: { gte: since } } }),
    prisma.syncLog.findMany({ where: { shopId, level: { in: ["warn", "error"] } }, orderBy: { createdAt: "desc" }, take: 10 }),
    prisma.workerHeartbeat.findMany({ where: { lastBeatAt: { gte: sinceHeartbeat } }, orderBy: { lastBeatAt: "desc" }, take: 1 }),
  ]);

  const connected = connection?.status === "ok";
  return {
    shop: json.data?.shop ?? null,
    shopId,
    locale,
    connectionStatus: connection?.status ?? "unconfigured",
    connected,
    pendingJobs,
    failedJobsLast24h,
    links,
    taxMapped,
    auditRun,
    webhooksOk: connected && webhookCount > 0,
    webhookCount,
    workerActive: workerHeartbeat.length > 0,
    workerLastBeatAt: workerHeartbeat[0]?.lastBeatAt.toISOString() ?? null,
    recentErrors: recentErrors.map((e) => ({ id: e.id, level: e.level, message: e.message, entity: e.entity, createdAt: e.createdAt.toISOString() })),
  };
};

/** Sync now: re-sync every known EntityLink (manual source; payload hydrated by worker). */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const links = await prisma.entityLink.findMany({ where: { shopId }, take: 500 });
  const stamp = Date.now();
  let queued = 0;
  for (const l of links) {
    const direction = manualDirectionForEntity(l.entityType);
    await enqueueSyncJob({
      shopId,
      entityType: l.entityType,
      entityId: l.shopifyId,
      direction,
      source: "manual",
      payload: { direction, shopifyGid: l.shopifyId, odooId: l.odooId },
      operation: "upsert",
      idempotencyKey: `sync_now:${shopId}:${l.entityType}:${l.shopifyId}:${stamp}`,
    });
    queued += 1;
  }
  return { ok: true, queued };
};

function connectionBadge(status: string, connected: boolean): { label: string; tone: "success" | "critical" | "warning" } {
  if (connected) return { label: "Connected", tone: "success" };
  if (status === "error") return { label: "Error", tone: "critical" };
  return { label: "Not set up", tone: "warning" };
}

export default function Index() {
  const d = useLoaderData<typeof loader>();
  const odooBadge = connectionBadge(d.connectionStatus, d.connected);
  const revalidator = useRevalidator();
  // Auto-refresh every 15s while there are pending jobs; always revalidate on mount.
  useEffect(() => {
    if (revalidator.state === "idle") revalidator.revalidate();
  }, []);
  useEffect(() => {
    if (!d.pendingJobs || d.pendingJobs === 0) return;
    const id = setInterval(() => { if (revalidator.state === "idle") revalidator.revalidate(); }, 15000);
    return () => clearInterval(id);
  }, [d.pendingJobs, revalidator]);
  const setupChecks = [
    { label: t("home.connectOdoo", d.locale), done: d.connected, href: "/app/connection", action: "Connect" },
    { label: t("home.runAudit", d.locale), done: d.connected && d.auditRun > 0, href: "/app/audit", action: "Run audit" },
    { label: t("home.mapTaxes", d.locale), done: d.connected && d.taxMapped > 0, href: "/app/mappings", action: t("home.mapTaxes", d.locale) },
    { label: "Verify webhooks", done: d.webhooksOk, href: "/app/status", action: "Review status" },
  ];

  return (
    <s-page heading={t("home.title", d.locale)}>
      <s-badge slot="accessory" tone={d.connected ? "success" : "warning"}>
        {d.connected ? t("status.connected", d.locale) : t("home.connectOdoo", d.locale)}
      </s-badge>
      <s-button slot="primary-action" variant="primary" href={d.connected ? "/app/status" : "/app/connection"}>
        {d.connected ? "View sync status" : "Connect Odoo"}
      </s-button>
      <s-button slot="secondary-actions" variant="secondary" href="/app/settings">Sync settings</s-button>
      <s-button slot="secondary-actions" variant="secondary" href="/app/logs">Open logs</s-button>

      <s-section heading="Actions">
        <s-stack direction="inline" gap="base">
          <s-button type="button" variant="secondary" onClick={() => revalidator.revalidate()}>Refresh</s-button>
          <Form method="post"><s-button type="submit" variant="secondary">Queue full sync</s-button></Form>
        </s-stack>
      </s-section>

      {!d.connected ? (
        <s-banner slot="supplemental-start" tone="warning" heading={t("home.connectOdoo", d.locale)}>
          {t("home.connectOdoo", d.locale)}. <s-link href="/app/connection">Open connection settings</s-link>
        </s-banner>
      ) : null}
      {d.connected && !d.workerActive ? (
        <s-banner slot="supplemental-start" tone="critical" heading="Worker stopped">
          Sync jobs will not complete until the worker is running. Open <s-link href="/app/status">Status</s-link> and click Start worker, or run <s-text>npx tsx scripts/worker.ts</s-text> in the repo.
        </s-banner>
      ) : null}
      {d.connected ? (
        <s-banner slot="supplemental-start" tone="info" heading="Order webhooks">
          Native Shopify order/customer webhooks need Protected customer data approval (Partner Dashboard). Until approved, use signed webhook tests or manual sync from Records.
        </s-banner>
      ) : null}

      <s-section heading="Store" subheading="Shopify and Odoo connection status.">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            {d.shop?.name ? `Shopify: ${d.shop.name} (${d.shop.myshopifyDomain ?? d.shopId})` : `Shopify: ${d.shopId}`}
          </s-paragraph>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-text color="subdued">Odoo</s-text>
            <s-badge tone={odooBadge.tone}>{odooBadge.label}</s-badge>
          </s-stack>
          <s-paragraph color="subdued">
            {t("home.plan", d.locale)}: {d.shop?.plan?.publicDisplayName ?? "—"}{d.shop?.plan?.shopifyPlus ? ` · ${t("home.shopifyPlus", d.locale)}` : ""}
          </s-paragraph>
          <s-stack direction="inline" gap="base" alignItems="center">
            <s-text color="subdued">Worker</s-text>
            <s-badge tone={d.workerActive ? "success" : "critical"}>{d.workerActive ? "Active" : "Stopped"}</s-badge>
            {d.workerLastBeatAt ? <s-text color="subdued">last check {d.workerLastBeatAt}</s-text> : null}
          </s-stack>
        </s-stack>
      </s-section>

      <s-section heading={t("home.setupChecklist", d.locale)} subheading="Finish setup to start syncing products, inventory, orders, customers, fulfillment, and accounting.">
        <s-stack direction="block" gap="base">
          {setupChecks.map((check) => (
            <s-stack key={check.label} direction="inline" gap="base" alignItems="center">
              <s-badge tone={check.done ? "success" : "warning"}>{check.done ? "Done" : "To do"}</s-badge>
              <s-text>{check.label}</s-text>
              {check.done ? null : <s-link href={check.href}>{check.action}</s-link>}
            </s-stack>
          ))}
        </s-stack>
      </s-section>

      <s-section heading="Sync health" subheading="Queue, webhook, mapping, and audit status.">
        <s-grid gridTemplateColumns="repeat(auto-fit, minmax(160px, 1fr))" gap="base">
          <s-link href="/app/records">
            <s-box padding="base" border="base" borderRadius="base" background="subdued">
              <s-stack direction="block" gap="base">
                <s-paragraph color="subdued">{t("home.pendingJobs", d.locale)}</s-paragraph>
                <s-heading>{d.pendingJobs}</s-heading>
              </s-stack>
            </s-box>
          </s-link>
          <s-link href="/app/logs?level=error">
            <s-box padding="base" border="base" borderRadius="base" background="subdued">
              <s-stack direction="block" gap="base">
                <s-paragraph color="subdued">Failed last 24h</s-paragraph>
                <s-heading>{d.failedJobsLast24h}</s-heading>
                <s-badge tone={d.failedJobsLast24h ? "critical" : "success"}>{d.failedJobsLast24h ? "Needs review" : "Healthy"}</s-badge>
              </s-stack>
            </s-box>
          </s-link>
          <s-link href="/app/status">
            <s-box padding="base" border="base" borderRadius="base" background="subdued">
              <s-stack direction="block" gap="base">
                <s-paragraph color="subdued">Webhooks last 24h</s-paragraph>
                <s-heading>{d.webhookCount}</s-heading>
                <s-badge tone={d.webhooksOk ? "success" : "warning"}>{d.webhooksOk ? "Receiving" : "None seen"}</s-badge>
              </s-stack>
            </s-box>
          </s-link>
          <s-link href="/app/mappings">
            <s-box padding="base" border="base" borderRadius="base" background="subdued">
              <s-stack direction="block" gap="base">
                <s-paragraph color="subdued">Tax mappings</s-paragraph>
                <s-heading>{d.taxMapped}</s-heading>
              </s-stack>
            </s-box>
          </s-link>
          <s-link href="/app/audit">
            <s-box padding="base" border="base" borderRadius="base" background="subdued">
              <s-stack direction="block" gap="base">
                <s-paragraph color="subdued">Audit runs</s-paragraph>
                <s-heading>{d.auditRun}</s-heading>
              </s-stack>
            </s-box>
          </s-link>
        </s-grid>
      </s-section>

      <s-section heading="Linked records" subheading="EntityLink counts by entity.">
        {d.links.length === 0 ? (
          <s-empty-state heading="No linked records yet">
            <s-text slot="subheading">Links appear after a sync runs. Run an audit or start sync to populate.</s-text>
            <s-button slot="primary-action" variant="primary" href={d.connected ? "/app/audit" : "/app/connection"}>
              {d.connected ? "Run audit" : "Connect Odoo"}
            </s-button>
          </s-empty-state>
        ) : (
          <s-table>
            <s-table-header-row><s-table-header listSlot="primary">Entity</s-table-header><s-table-header>Count</s-table-header></s-table-header-row>
            <s-table-body>
              {d.links.map((l) => (
                <s-table-row key={l.entityType}><s-table-cell>{l.entityType}</s-table-cell><s-table-cell>{l._count._all}</s-table-cell></s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      <s-section heading="Recent errors" subheading="Latest warnings and errors across sync.">
        {d.recentErrors.length === 0 ? (
          <s-empty-state heading="No recent errors">
            <s-text slot="subheading">Sync issues will appear here. Review all entries in logs.</s-text>
            <s-button slot="primary-action" variant="primary" href="/app/logs">Open logs</s-button>
          </s-empty-state>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Level</s-table-header><s-table-header>Entity</s-table-header><s-table-header>Message</s-table-header><s-table-header>When</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {d.recentErrors.map((e) => (
                <s-table-row key={e.id}>
                  <s-table-cell><s-badge tone={e.level === "error" ? "critical" : "warning"}>{e.level}</s-badge></s-table-cell>
                  <s-table-cell>{e.entity ?? "—"}</s-table-cell>
                  <s-table-cell>{e.message}</s-table-cell>
                  <s-table-cell>{new Date(e.createdAt).toLocaleString()}</s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { enqueueSyncJob, upsertEntityLink, odooModelFor } from "../persistence.server";

/** R10 + Wave E3: /app/matching — review queue + approve/reject/link + run matching. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const candidates = await prisma.matchCandidate.findMany({ where: { shopId: session.shop }, orderBy: { score: "desc" }, take: 100 });
  const links = await prisma.entityLink.findMany({ where: { shopId: session.shop }, orderBy: { lastSyncedAt: "desc" }, take: 100 });
  return { candidates, links };
};

type MatchResult = { ok: true; message: string } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<MatchResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

    try {
    if (intent === "unlink") {
      const linkId = String(form.get("linkId") ?? "");
      if (!linkId) return { ok: false, error: "Missing link id." };
      await prisma.entityLink.deleteMany({ where: { id: linkId, shopId } });
      return { ok: true, message: "Link removed." };
    }

    // ---- run matching (enqueues matching job processed by worker) ----
    if (intent === "run_matching") {
      await enqueueSyncJob({
        shopId, entityType: "matching", entityId: `matching:${Date.now()}`, direction: "bidirectional", source: "manual",
        payload: { entity: "product" }, operation: "match", idempotencyKey: `matching:${shopId}:${Date.now()}`,
      });
      return { ok: true, message: "Matching queued. Refresh shortly to see candidates." };
    }

    const id = String(form.get("id") ?? "");
    if (!id) return { ok: false, error: "Missing candidate id." };
    const candidate = await prisma.matchCandidate.findFirst({ where: { id, shopId } });
    if (!candidate) return { ok: false, error: "Candidate not found." };

    if (intent === "approve") {
      await prisma.matchCandidate.update({ where: { id }, data: { status: "approved" } });
      return { ok: true, message: "Candidate approved." };
    }

    if (intent === "reject") {
      await prisma.matchCandidate.update({ where: { id }, data: { status: "rejected" } });
      return { ok: true, message: "Candidate rejected." };
    }

    if (intent === "link" || intent === "approve_and_link") {
      // create EntityLink (shop-scoped) mapping Shopify↔Odoo
      const odooModel = odooModelFor(candidate.entity);
      await upsertEntityLink({
        shopId, entityType: candidate.entity, shopifyId: candidate.shopifyId, status: "ok", odooModel, odooId: candidate.odooId, lastWrittenBy: "manual",
      });
      await prisma.matchCandidate.update({ where: { id }, data: { status: "linked" } });
      return { ok: true, message: `Linked ${candidate.shopifyId} ↔ ${odooModel}#${candidate.odooId}.` };
    }

    // manual link: explicit shopifyId + odooId overrides
    if (intent === "manual_link") {
      const shopifyId = String(form.get("shopify_id") ?? "").trim();
      const odooId = String(form.get("odoo_id") ?? "").trim();
      const entity = String(form.get("entity") ?? candidate.entity);
      if (!shopifyId || !odooId) return { ok: false, error: "shopify_id and odoo_id are required." };
      await upsertEntityLink({ shopId, entityType: entity, shopifyId, status: "ok", odooModel: odooModelFor(entity), odooId, lastWrittenBy: "manual" });
      await prisma.matchCandidate.update({ where: { id }, data: { status: "linked", shopifyId, odooId } });
      return { ok: true, message: `Manually linked ${shopifyId} ↔ ${odooId}.` };
    }

    return { ok: false, error: "Unknown intent." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
};

function methodLabel(method: string): string {
  const labels: Record<string, string> = { sku: "SKU exact", barcode: "Barcode exact", title: "Title match", title_token: "Title match" };
  return labels[method] ?? method;
}

export default function Matching() {
  const { candidates, links } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  return (
    <s-page heading="Matching">
      {actionData?.ok === true ? <s-banner tone="success">{actionData.message}</s-banner> : null}
      {actionData?.ok === false ? <s-banner tone="critical">{actionData.error}</s-banner> : null}

      <s-section heading="How matching works" subheading="Scores exact SKU, then barcode, then normalized title. Worker must be running.">
        <s-paragraph>Auto-link only happens when enabled in settings and the score is above the threshold. Otherwise review candidates below.</s-paragraph>
        <Form method="post"><input type="hidden" name="intent" value="run_matching" /><s-button type="submit" variant="primary">Run matching</s-button></Form>
      </s-section>

      <s-section heading="Match candidates" subheading="Review queue.">
        {candidates.length === 0 ? (
          <s-empty-state heading="No candidates yet">
            <s-text slot="subheading">Run matching to score Shopify products against Odoo templates (SKU → barcode → title).</s-text>
            <Form method="post" slot="primary-action"><input type="hidden" name="intent" value="run_matching" /><s-button type="submit" variant="primary">Run matching</s-button></Form>
          </s-empty-state>
        ) : (
          <s-table>
            <s-table-header-row><s-table-header listSlot="primary">Entity</s-table-header><s-table-header>Shopify ID</s-table-header><s-table-header>Odoo ID</s-table-header><s-table-header>Score</s-table-header><s-table-header>Method</s-table-header><s-table-header>Status</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
            <s-table-body>
              {candidates.map((c) => (
                <s-table-row key={c.id}>
                  <s-table-cell>{c.entity}</s-table-cell><s-table-cell>{c.shopifyId}</s-table-cell><s-table-cell>{c.odooId}</s-table-cell><s-table-cell>{Math.round(c.score * 100)}% · {methodLabel(c.method)}</s-table-cell><s-table-cell>{methodLabel(c.method)}</s-table-cell><s-table-cell><s-badge tone={c.status === "linked" ? "success" : c.status === "approved" ? "neutral" : c.status === "rejected" ? "critical" : "neutral"}>{c.status}</s-badge></s-table-cell>
                  <s-table-cell>
                    {c.status === "pending" ? (
                      <s-stack direction="inline" gap="base">
                        <Form method="post"><input type="hidden" name="intent" value="approve" /><input type="hidden" name="id" value={c.id} /><s-button type="submit" variant="secondary">Approve</s-button></Form>
                        <Form method="post"><input type="hidden" name="intent" value="link" /><input type="hidden" name="id" value={c.id} /><s-button type="submit" variant="primary">Link</s-button></Form>
                        <Form method="post"><input type="hidden" name="intent" value="reject" /><input type="hidden" name="id" value={c.id} /><s-button type="submit" variant="secondary" tone="critical">Reject</s-button></Form>
                      </s-stack>
                    ) : null}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      <s-section heading="Entity links">
        {links.length === 0 ? (
          <s-empty-state heading="No matches yet"><s-text slot="subheading">Links appear after sync.</s-text></s-empty-state>
        ) : (
          <s-table>
            <s-table-header-row><s-table-header listSlot="primary">Entity</s-table-header><s-table-header>Shopify ID</s-table-header><s-table-header>Odoo</s-table-header><s-table-header>Status</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
            <s-table-body>
              {links.map((l) => (
                <s-table-row key={l.id}><s-table-cell>{l.entityType}</s-table-cell><s-table-cell>{l.shopifyId}</s-table-cell><s-table-cell>{l.odooModel}#{l.odooId}</s-table-cell><s-table-cell><s-badge tone={l.status === "ok" ? "success" : l.status === "error" ? "critical" : "neutral"}>{l.status}</s-badge></s-table-cell><s-table-cell><Form method="post"><input type="hidden" name="intent" value="unlink" /><input type="hidden" name="linkId" value={l.id} /><s-button type="submit" variant="secondary" tone="critical">Unlink</s-button></Form></s-table-cell></s-table-row>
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

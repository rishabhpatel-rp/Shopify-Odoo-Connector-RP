import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** R10 + Wave E7: /app/conflicts — conflicts + error review + resolve actions. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const records = await prisma.conflictRecord.findMany({
    where: { shopId: session.shop },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { records };
};

type ConflictResult = { ok: true; message: string } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ConflictResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  try {
    const id = String(form.get("id") ?? "");
    if (!id) return { ok: false, error: "Missing conflict id." };
    const conflict = await prisma.conflictRecord.findFirst({ where: { id, shopId } });
    if (!conflict) return { ok: false, error: "Conflict not found." };

    let resolution: string;
    let resolvedValue: unknown;
    switch (intent) {
      case "resolve_shopify":
        resolution = "shopify";
        resolvedValue = conflict.shopifyValue;
        break;
      case "resolve_odoo":
        resolution = "odoo";
        resolvedValue = conflict.odooValue;
        break;
      case "resolve_manual": {
        resolution = "manual";
        const raw = String(form.get("manual_value") ?? "").trim();
        try { resolvedValue = raw ? JSON.parse(raw) : raw; } catch { resolvedValue = raw; }
        break;
      }
      case "resolve_master":
        resolution = "master";
        break;
      default:
        return { ok: false, error: "Unknown intent." };
    }

    // persist resolution (+ manual value into the winning side column)
    await prisma.conflictRecord.update({
      where: { id },
      data: {
        resolution,
        resolvedAt: new Date(),
        ...(intent === "resolve_manual" ? { shopifyValue: resolvedValue as object, odooValue: resolvedValue as object } : {}),
      },
    });

    return { ok: true, message: `Conflict resolved as ${resolution}.` };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
};

export default function Conflicts() {
  const { records } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();
  return (
    <s-page heading="Conflicts">
      {actionData?.ok === true ? <s-banner tone="success">{actionData.message}</s-banner> : null}
      {actionData?.ok === false ? <s-banner tone="critical">{actionData.error}</s-banner> : null}

      <s-section heading="Conflict records">
        {records.length === 0 ? (
          <s-empty-state heading="No conflicts"><s-text slot="subheading">Conflicts requiring review will appear here.</s-text></s-empty-state>
        ) : (
          <s-table>
            <s-table-header-row><s-table-header listSlot="primary">Entity</s-table-header><s-table-header>Field</s-table-header><s-table-header>Shopify</s-table-header><s-table-header>Odoo</s-table-header><s-table-header>Resolution</s-table-header><s-table-header>Resolve</s-table-header></s-table-header-row>
            <s-table-body>
              {records.map((c) => (
                <s-table-row key={c.id}>
                  <s-table-cell>{c.entity}</s-table-cell><s-table-cell>{c.field}</s-table-cell>
                  <s-table-cell><code>{JSON.stringify(c.shopifyValue)?.slice(0, 60) ?? "—"}</code></s-table-cell>
                  <s-table-cell><code>{JSON.stringify(c.odooValue)?.slice(0, 60) ?? "—"}</code></s-table-cell>
                  <s-table-cell><s-badge tone={c.resolution ? "success" : "warning"}>{c.resolution ?? "unresolved"}</s-badge></s-table-cell>
                  <s-table-cell>
                    {!c.resolution ? (
                      <s-stack direction="inline" gap="base">
                        <Form method="post"><input type="hidden" name="intent" value="resolve_shopify" /><input type="hidden" name="id" value={c.id} /><s-button type="submit" variant="secondary">Shopify master</s-button></Form>
                        <Form method="post"><input type="hidden" name="intent" value="resolve_odoo" /><input type="hidden" name="id" value={c.id} /><s-button type="submit" variant="secondary">Odoo master</s-button></Form>
                        <Form method="post"><input type="hidden" name="intent" value="resolve_manual" /><input type="hidden" name="id" value={c.id} />
                          <s-stack direction="inline" gap="base"><s-text-field label="Manual value (JSON)" name="manual_value" /><s-button type="submit" variant="secondary">Manual</s-button></s-stack>
                        </Form>
                      </s-stack>
                    ) : null}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>

      <s-section heading="Conflicts & errors">
        <s-button variant="secondary" href="/app/logs">Open logs</s-button>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

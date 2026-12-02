import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

const ENTITIES = [
  { key: "product",     label: "Products",     directions: ["odoo_to_shopify", "shopify_to_odoo", "both"] },
  { key: "inventory",   label: "Inventory",    directions: ["odoo_to_shopify", "shopify_to_odoo", "both"] },
  { key: "order",       label: "Orders",       directions: ["shopify_to_odoo"] },
  { key: "customer",    label: "Customers",    directions: ["odoo_to_shopify", "shopify_to_odoo", "both"] },
  { key: "fulfillment", label: "Fulfillment",  directions: ["odoo_to_shopify"] },
  { key: "refund",      label: "Refunds",      directions: ["shopify_to_odoo"] },
  { key: "payout",      label: "Payouts",      directions: ["shopify_to_odoo"] },
  { key: "metafield",   label: "Metafields",   directions: ["odoo_to_shopify", "shopify_to_odoo", "both"] },
  { key: "crm",         label: "CRM (abandoned checkouts)", directions: ["shopify_to_odoo"] },
] as const;

type _EntityKey = typeof ENTITIES[number]["key"];

interface SyncSettingRow {
  entity: string;
  enabled: boolean;
  direction: string;
  schedule: string;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const rows = await prisma.syncSetting.findMany({ where: { shopId } });
  const map: Record<string, SyncSettingRow> = {};
  for (const r of rows) {
    map[r.entity] = { entity: r.entity, enabled: r.enabled, direction: r.direction, schedule: r.schedule ?? "realtime" };
  }
  return { settings: map };
};

type ActionResult = { ok: true; saved: string[] } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const saved: string[] = [];

  for (const ent of ENTITIES) {
    const enabled = form.get(`${ent.key}_enabled`) === "on";
    const direction = String(form.get(`${ent.key}_direction`) ?? "odoo_to_shopify");
    const schedule = String(form.get(`${ent.key}_schedule`) ?? "realtime");

    await prisma.syncSetting.upsert({
      where: { shopId_entity: { shopId, entity: ent.key } },
      create: { shopId, entity: ent.key, enabled, direction, schedule },
      update: { enabled, direction, schedule },
    });
    saved.push(ent.key);
  }

  return { ok: true, saved };
};

export default function SettingsPage() {
  const { settings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <s-page heading="Sync settings">
      {actionData?.ok === true ? (
        <s-banner tone="success">Settings saved for: {actionData.saved.join(", ")}.</s-banner>
      ) : null}
      {actionData?.ok === false ? (
        <s-banner tone="critical">{actionData.error}</s-banner>
      ) : null}

      <Form method="post">
        {ENTITIES.map((ent) => {
          const s = settings[ent.key];
          const enabled = s?.enabled ?? false;
          const direction = s?.direction ?? ent.directions[0];
          const schedule = s?.schedule ?? "realtime";

          return (
            <s-section key={ent.key} heading={ent.label}>
              <s-stack direction="block" gap="base">
                <s-checkbox
                  label={`Enable ${ent.label} sync`}
                  name={`${ent.key}_enabled`}
                  checked={enabled}
                />
                <s-select
                  label="Direction"
                  name={`${ent.key}_direction`}
                  value={direction}
                  options={JSON.stringify(
                    ent.directions.map((d) => ({
                      label: d.replace(/_/g, " → ").replace("shopify → to → odoo", "Shopify → Odoo").replace("odoo → to → shopify", "Odoo → Shopify").replace("both", "Both (two-way)"),
                      value: d,
                    }))
                  )}
                />
                <s-select
                  label="Schedule"
                  name={`${ent.key}_schedule`}
                  value={schedule}
                  options={JSON.stringify([
                    { label: "Real-time (webhooks)", value: "realtime" },
                    { label: "Every 15 minutes", value: "15min" },
                    { label: "Hourly", value: "1h" },
                    { label: "Every 6 hours", value: "6h" },
                    { label: "Daily (midnight)", value: "daily" },
                    { label: "Manual only", value: "manual" },
                  ])}
                />
              </s-stack>
            </s-section>
          );
        })}

        <s-section>
          <s-button type="submit" variant="primary">Save all settings</s-button>
        </s-section>
      </Form>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

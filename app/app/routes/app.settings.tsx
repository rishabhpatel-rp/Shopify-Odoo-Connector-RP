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
  pollEnabled?: boolean;
  dryRun?: boolean;
}

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const rows = await prisma.syncSetting.findMany({ where: { shopId } });
  const map: Record<string, SyncSettingRow> = {};
  for (const r of rows) {
    const options = (r.options && typeof r.options === "object" && !Array.isArray(r.options) ? r.options : {}) as Record<string, unknown>;
    map[r.entity] = {
      entity: r.entity, enabled: r.enabled, direction: r.direction, schedule: r.schedule ?? "realtime",
      pollEnabled: options["pollEnabled"] === true,
      dryRun: options["dryRun"] === true,
    };
  }
  return { settings: map };
};

type ActionResult = { ok: true; saved: string[] } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<ActionResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const saved: string[] = [];
  const only = String(form.get("only") ?? "").trim(); // per-entity save

  for (const ent of ENTITIES) {
    if (only && ent.key !== only) continue; // per-entity save: skip others
    const enabled = form.get(`${ent.key}_enabled`) === "on";
    const direction = String(form.get(`${ent.key}_direction`) ?? "odoo_to_shopify");
    const schedule = String(form.get(`${ent.key}_schedule`) ?? "realtime");

    // payout: preserve + set pollEnabled/dryRun options (C3.1/C3.2); never clobber poller cursor.
    if (ent.key === "payout") {
      const existing = await prisma.syncSetting.findUnique({ where: { shopId_entity: { shopId, entity: "payout" } } });
      const prev = (existing?.options && typeof existing.options === "object" && !Array.isArray(existing.options) ? existing.options : {}) as Record<string, unknown>;
      const options = {
        ...prev,
        pollEnabled: form.get("payout_pollEnabled") === "on",
        dryRun: form.get("payout_dryRun") === "on",
      };
      await prisma.syncSetting.upsert({
        where: { shopId_entity: { shopId, entity: "payout" } },
        create: { shopId, entity: "payout", enabled, direction, schedule, options },
        update: { enabled, direction, schedule, options },
      });
      saved.push(ent.key);
      continue;
    }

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
    <s-page heading="Sync settings" inlineSize="base">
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
                <s-select label="Direction" name={`${ent.key}_direction`} value={direction}>
                  {ent.directions.map((d) => (
                    <s-option key={d} value={d}>
                      {d.replace(/_/g, " → ").replace("shopify → to → odoo", "Shopify → Odoo").replace("odoo → to → shopify", "Odoo → Shopify").replace("both", "Both (two-way)")}
                    </s-option>
                  ))}
                </s-select>
                <s-select label="Polling schedule (worker)" name={`${ent.key}_schedule`} value={schedule}>
                  <s-option value="realtime">Real-time (webhooks)</s-option>
                  <s-option value="15min">Every 15 minutes</s-option>
                  <s-option value="1h">Hourly</s-option>
                  <s-option value="6h">Every 6 hours</s-option>
                  <s-option value="daily">Daily (midnight)</s-option>
                  <s-option value="manual">Manual only</s-option>
                </s-select>
                <s-badge tone="warning">Schedule enforced when worker is running</s-badge>
                {ent.key === "payout" ? (
                  <>
                    <s-checkbox
                      label="Poll Shopify Payments payouts (needs payout read scope + protected-data approval)"
                      name="payout_pollEnabled"
                      checked={s?.pollEnabled ?? false}
                    />
                    <s-checkbox
                      label="Dry-run balanced journal (no Odoo write)"
                      name="payout_dryRun"
                      checked={s?.dryRun ?? false}
                    />
                  </>
                ) : null}
                <s-paragraph color="subdued">{ent.label} changes are saved with Save all settings.</s-paragraph>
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

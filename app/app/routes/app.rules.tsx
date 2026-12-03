import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

/** R10 + R12 + Wave E2: /app/rules — config-over-code sync rules + rule-set CRUD. */
export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const [settings, ruleSets] = await Promise.all([
    prisma.syncSetting.findMany({ where: { shopId }, orderBy: { entity: "asc" } }),
    prisma.ruleSet.findMany({ where: { shopId }, orderBy: [{ entity: "asc" }, { priority: "asc" }] }),
  ]);
  return { settings, ruleSets };
};

const RULE_ENTITIES = ["order", "product"] as const;

const EXAMPLE_DEFINITION = JSON.stringify(
  {
    conditions: { field: "totalPrice", op: "gt", value: 100 },
    actions: [{ type: "add_tag", tag: "vip" }],
  },
  null,
  2,
);

type RuleResult = { ok: true; message: string } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<RuleResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  try {
    if (intent === "create_rule" || intent === "update_rule") {
      const name = String(form.get("name") ?? "").trim();
      const entity = String(form.get("entity") ?? "order");
      const enabled = form.get("enabled") === "on" || form.get("enabled") === "true";
      const priority = Number.parseInt(String(form.get("priority") ?? "100"), 10);
      const definitionRaw = String(form.get("definition") ?? "").trim();
      if (!name) return { ok: false, error: "Rule name is required." };
      if (!(RULE_ENTITIES as readonly string[]).includes(entity)) return { ok: false, error: "Entity must be order or product." };
      let definition: unknown;
      try { definition = JSON.parse(definitionRaw); } catch { return { ok: false, error: "Definition must be valid JSON." }; }
      // validate shape
      const d = (definition && typeof definition === "object" ? definition : {}) as Record<string, unknown>;
      if (!("conditions" in d) || !Array.isArray(d["actions"])) return { ok: false, error: "Definition needs `conditions` and `actions` (array)." };

      if (intent === "create_rule") {
        await prisma.ruleSet.create({ data: { shopId, entity, name, definition: definition as object, enabled, priority: Number.isFinite(priority) ? priority : 100 } });
        return { ok: true, message: `Rule "${name}" created.` };
      }
      const id = String(form.get("id") ?? "");
      if (!id) return { ok: false, error: "Missing rule id." };
      await prisma.ruleSet.updateMany({ where: { id, shopId }, data: { entity, name, definition: definition as object, enabled, priority: Number.isFinite(priority) ? priority : 100 } });
      return { ok: true, message: `Rule "${name}" updated.` };
    }

    if (intent === "delete_rule") {
      const id = String(form.get("id") ?? "");
      await prisma.ruleSet.deleteMany({ where: { id, shopId } });
      return { ok: true, message: "Rule deleted." };
    }

    if (intent === "toggle_rule") {
      const id = String(form.get("id") ?? "");
      const enabled = String(form.get("enabled") ?? "true") === "true";
      await prisma.ruleSet.updateMany({ where: { id, shopId }, data: { enabled } });
      return { ok: true, message: enabled ? "Rule enabled." : "Rule disabled." };
    }

    return { ok: false, error: "Unknown intent." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Failed." };
  }
};

export default function Rules() {
  const { ruleSets } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <s-page heading="Rules">
      {actionData?.ok === true ? <s-banner tone="success">{actionData.message}</s-banner> : null}
      {actionData?.ok === false ? <s-banner tone="critical">{actionData.error}</s-banner> : null}

      {/* Wave E2 rule-set editor */}
      <s-section heading="Order / product rule sets" subheading="JSON conditions (and/or/not + ops) + actions. Applied by the rules engine before sync.">
        <s-badge tone="info">Applied on order / product sync</s-badge>
        <Form method="post">
          <input type="hidden" name="intent" value="create_rule" />
          <s-stack direction="block" gap="base">
            <s-text-field label="Name" name="name" required />
            <s-select label="Entity" name="entity">
              {RULE_ENTITIES.map((e) => (<s-option key={e} value={e}>{e}</s-option>))}
            </s-select>
            <s-number-field label="Priority (lower runs first)" name="priority" value="100" />
            <s-checkbox label="Enabled" name="enabled" checked />
            <s-text-area label="Definition (JSON)" name="definition" placeholder={EXAMPLE_DEFINITION} rows={8} required />
            <s-button type="submit" variant="primary">Add rule</s-button>
          </s-stack>
        </Form>

        {ruleSets.length > 0 ? (
          <s-table>
            <s-table-header-row><s-table-header listSlot="primary">Name</s-table-header><s-table-header>Entity</s-table-header><s-table-header>Priority</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Definition</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
            <s-table-body>
              {ruleSets.map((r) => (
                <s-table-row key={r.id}>
                  <s-table-cell>{r.name}</s-table-cell>
                  <s-table-cell>{r.entity}</s-table-cell>
                  <s-table-cell>{String(r.priority)}</s-table-cell>
                  <s-table-cell><s-badge tone={r.enabled ? "success" : "neutral"}>{r.enabled ? "on" : "off"}</s-badge></s-table-cell>
                  <s-table-cell><code>{JSON.stringify(r.definition).slice(0, 120)}</code></s-table-cell>
                  <s-table-cell>
                    <s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="toggle_rule" /><input type="hidden" name="id" value={r.id} /><input type="hidden" name="enabled" value={r.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{r.enabled ? "Disable" : "Enable"}</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_rule" /><input type="hidden" name="id" value={r.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                    </s-stack>
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        ) : (
          <s-empty-state heading="No rule sets yet"><s-text slot="subheading">Add one above. Defaults apply.</s-text></s-empty-state>
        )}
      </s-section>

      <s-section heading="Sync rules" subheading="Configured per entity. Defaults apply when no row exists.">
        <s-button variant="secondary" href="/app/settings">Sync settings</s-button>
      </s-section>
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

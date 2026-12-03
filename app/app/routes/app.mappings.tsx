import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, redirect, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";
import { resolveOdooStoredConnection } from "../sync-runtime.server";
import { connect, decryptOdooCredentials } from "@shopify-odoo/odoo-client";

const TABS = ["tax", "payment", "shipping", "location", "journal", "pricelist"] as const;
type Tab = (typeof TABS)[number];

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;

  const [taxMappings, paymentMappings, shippingMappings, locationMappings, journalMappings, pricelistMappings, connection] = await Promise.all([
    prisma.taxMapping.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    prisma.paymentMapping.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    prisma.shippingMapping.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    prisma.locationMapping.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    prisma.journalMapping.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    prisma.pricelistMapping.findMany({ where: { shopId }, orderBy: { createdAt: "desc" } }),
    prisma.odooConnection.findFirst({ where: { shopId }, orderBy: { updatedAt: "desc" }, select: { url: true } }),
  ]);

  const url = new URL(request.url);
  const rawTab = url.searchParams.get("tab") ?? "tax";
  const tab = (TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : "tax";

  return { tab, taxMappings, paymentMappings, shippingMappings, locationMappings, journalMappings, pricelistMappings, odooBaseUrl: connection?.url ?? null };
};

type SaveResult = { ok: true; message: string } | { ok: false; error: string };

const ODOO_MODEL_FOR: Record<Tab, string> = {
  tax: "account.tax",
  payment: "account.journal",
  shipping: "delivery.carrier",
  location: "stock.warehouse",
  journal: "account.journal",
  pricelist: "product.pricelist",
};

function parsePositiveInt(raw: string): number | null {
  const s = raw.trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number.parseInt(s, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Best-effort Odoo existence check; never blocks save on Odoo errors (returns verified flag). */
async function verifyOdooId(shopId: string, model: string, id: number): Promise<{ verified: boolean; note: string }> {
  try {
    const stored = await resolveOdooStoredConnection(shopId);
    if (!stored) return { verified: false, note: "no Odoo connection; id not verified" };
    const creds = decryptOdooCredentials(stored);
    const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });
    const found = await transport.searchRead(model, { domain: [["id", "=", id]], fields: ["id"], limit: 1 });
    return found.length > 0 ? { verified: true, note: `verified in Odoo (${model}#${id})` } : { verified: false, note: `not found in Odoo (${model}#${id})` };
  } catch (e) {
    return { verified: false, note: `Odoo check skipped: ${e instanceof Error ? e.message : "error"}` };
  }
}

export const action = async ({ request }: ActionFunctionArgs): Promise<SaveResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");
  const verify = form.get("verify_odoo") === "on" || form.get("verify_odoo") === "true";
  const url = new URL(request.url);
  const rawTab = url.searchParams.get("tab") ?? "tax";
  const tab = (TABS as readonly string[]).includes(rawTab) ? (rawTab as Tab) : "tax";

  try {
    // ---- delete ----
    if (intent.startsWith("delete_")) {
      const kind = intent.slice("delete_".length);
      const id = String(form.get("id") ?? "");
      if (!id) return { ok: false, error: "Missing id." };
      const where = { id, shopId };
      switch (kind) {
        case "tax": await prisma.taxMapping.deleteMany({ where }); break;
        case "payment": await prisma.paymentMapping.deleteMany({ where }); break;
        case "shipping": await prisma.shippingMapping.deleteMany({ where }); break;
        case "location": await prisma.locationMapping.deleteMany({ where }); break;
        case "journal": await prisma.journalMapping.deleteMany({ where }); break;
        case "pricelist": await prisma.pricelistMapping.deleteMany({ where }); break;
        default: return { ok: false, error: "Unknown delete target." };
      }
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    // ---- enable/disable ----
    if (intent.startsWith("toggle_")) {
      const kind = intent.slice("toggle_".length);
      const id = String(form.get("id") ?? "");
      const enabled = String(form.get("enabled") ?? "true") === "true";
      const where = { id, shopId };
      const data = { enabled };
      switch (kind) {
        case "tax": await prisma.taxMapping.updateMany({ where, data }); break;
        case "payment": await prisma.paymentMapping.updateMany({ where, data }); break;
        case "shipping": await prisma.shippingMapping.updateMany({ where, data }); break;
        case "location": await prisma.locationMapping.updateMany({ where, data }); break;
        case "journal": await prisma.journalMapping.updateMany({ where, data }); break;
        case "pricelist": await prisma.pricelistMapping.updateMany({ where, data }); break;
        default: return { ok: false, error: "Unknown toggle target." };
      }
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    if (intent === "save_tax") {
      const shopifyTax = String(form.get("shopify_tax") ?? "").trim();
      const odooTaxId = parsePositiveInt(String(form.get("odoo_tax_id") ?? ""));
      if (!shopifyTax || odooTaxId === null) return { ok: false, error: "Shopify tax rate and a positive integer Odoo tax ID are required." };
      if (verify) await verifyOdooId(shopId, "account.tax", odooTaxId);
      await prisma.taxMapping.upsert({ where: { shopId_shopifyTaxName: { shopId, shopifyTaxName: shopifyTax } }, create: { shopId, shopifyTaxName: shopifyTax, odooTaxId, enabled: true }, update: { odooTaxId } });
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    if (intent === "save_payment") {
      const gateway = String(form.get("gateway") ?? "").trim();
      const odooJournalId = parsePositiveInt(String(form.get("odoo_journal_id") ?? ""));
      if (!gateway || odooJournalId === null) return { ok: false, error: "Gateway and a positive integer Odoo journal ID are required." };
      if (verify) await verifyOdooId(shopId, "account.journal", odooJournalId);
      await prisma.paymentMapping.upsert({ where: { shopId_gateway: { shopId, gateway } }, create: { shopId, gateway, odooJournalId, enabled: true }, update: { odooJournalId } });
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    if (intent === "save_shipping") {
      const shopifyHandle = String(form.get("shopify_shipping") ?? "").trim();
      const odooCarrierId = parsePositiveInt(String(form.get("odoo_carrier_id") ?? ""));
      if (!shopifyHandle || odooCarrierId === null) return { ok: false, error: "Shipping method and a positive integer Odoo carrier ID are required." };
      if (verify) await verifyOdooId(shopId, "delivery.carrier", odooCarrierId);
      await prisma.shippingMapping.upsert({ where: { shopId_shopifyShippingHandle: { shopId, shopifyShippingHandle: shopifyHandle } }, create: { shopId, shopifyShippingHandle: shopifyHandle, odooCarrierId, enabled: true }, update: { odooCarrierId } });
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    if (intent === "save_location") {
      const shopifyLocationId = String(form.get("shopify_location_id") ?? "").trim();
      const odooWarehouseId = parsePositiveInt(String(form.get("odoo_warehouse_id") ?? ""));
      if (!shopifyLocationId || odooWarehouseId === null) return { ok: false, error: "Shopify location ID and a positive integer Odoo warehouse ID are required." };
      if (verify) await verifyOdooId(shopId, "stock.warehouse", odooWarehouseId);
      await prisma.locationMapping.upsert({ where: { shopId_shopifyLocationId: { shopId, shopifyLocationId } }, create: { shopId, shopifyLocationId, odooWarehouseId, enabled: true }, update: { odooWarehouseId } });
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    if (intent === "save_journal") {
      const gateway = String(form.get("gateway") ?? "").trim();
      const odooJournalId = parsePositiveInt(String(form.get("odoo_journal_id") ?? ""));
      if (!gateway || odooJournalId === null) return { ok: false, error: "Gateway and a positive integer Odoo journal ID are required." };
      if (verify) await verifyOdooId(shopId, "account.journal", odooJournalId);
      await prisma.journalMapping.upsert({ where: { shopId_gateway: { shopId, gateway } }, create: { shopId, gateway, odooJournalId, enabled: true }, update: { odooJournalId } });
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    if (intent === "save_pricelist") {
      const marketOrCatalog = String(form.get("market_or_catalog") ?? "").trim();
      const odooPricelistId = parsePositiveInt(String(form.get("odoo_pricelist_id") ?? ""));
      if (!marketOrCatalog || odooPricelistId === null) return { ok: false, error: "Market/catalog and a positive integer Odoo pricelist ID are required." };
      if (verify) await verifyOdooId(shopId, "product.pricelist", odooPricelistId);
      await prisma.pricelistMapping.upsert({ where: { shopId_marketOrCatalog: { shopId, marketOrCatalog } }, create: { shopId, marketOrCatalog, odooPricelistId, enabled: true }, update: { odooPricelistId } });
      throw redirect(`/app/mappings?tab=${tab}`);
    }

    // ---- explicit Odoo lookup ----
    if (intent.startsWith("lookup_")) {
      const kind = intent.slice("lookup_".length) as Tab;
      const id = parsePositiveInt(String(form.get("odoo_id") ?? ""));
      if (id === null) return { ok: false, error: "Enter a positive integer Odoo ID to look up." };
      const model = ODOO_MODEL_FOR[kind] ?? "product.template";
      const v = await verifyOdooId(shopId, model, id);
      return v.verified ? { ok: true, message: `Found ${model}#${id} in Odoo.` } : { ok: false, error: v.note };
    }

    return { ok: false, error: "Unknown intent." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed." };
  }
};

const TAB_LABELS: Record<Tab, string> = { tax: "Tax", payment: "Payment", shipping: "Shipping", location: "Location", journal: "Journal", pricelist: "Pricelist" };

export default function MappingsPage() {
  const { tab, taxMappings, paymentMappings, shippingMappings, locationMappings, journalMappings, pricelistMappings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <s-page heading="Mappings">
      {actionData?.ok === true ? <s-banner tone="success">{actionData.message}</s-banner> : null}
      {actionData?.ok === false ? <s-banner tone="critical">{actionData.error}</s-banner> : null}

      <s-stack direction="inline" gap="base">
        {TABS.map((t) => (
          <s-button key={t} href={`/app/mappings?tab=${t}`} variant={tab === t ? "primary" : "secondary"}>
            {TAB_LABELS[t]}
          </s-button>
        ))}
      </s-stack>

      {tab === "tax" ? (
        <s-section heading="Tax mappings — Shopify tax rate → Odoo account.tax">
          <s-paragraph>Map each Shopify tax rate name to an Odoo tax ID. Find tax IDs in Odoo → Accounting → Taxes.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_tax" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify tax name" name="shopify_tax" placeholder="e.g. GST 10%" />
              <s-number-field label="Odoo tax ID" name="odoo_tax_id" placeholder="e.g. 7" />
              <s-checkbox label="Verify in Odoo" name="verify_odoo" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {taxMappings.length > 0 ? (
            <s-table>
              <s-table-header-row><s-table-header listSlot="primary">Shopify tax name</s-table-header><s-table-header>Odoo tax ID</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
              <s-table-body>
                {taxMappings.map((m) => (
                  <s-table-row key={m.id}>
                    <s-table-cell>{m.shopifyTaxName}</s-table-cell>
                    <s-table-cell>{String(m.odooTaxId)}</s-table-cell>
                    <s-table-cell><s-badge tone={m.enabled ? "success" : "neutral"}>{m.enabled ? "Yes" : "No"}</s-badge></s-table-cell>
                    <s-table-cell>
                      <s-stack direction="inline" gap="base">
                        <Form method="post"><input type="hidden" name="intent" value="toggle_tax" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{m.enabled ? "Disable" : "Enable"}</s-button></Form>
                        <Form method="post"><input type="hidden" name="intent" value="delete_tax" /><input type="hidden" name="id" value={m.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                      </s-stack>
                    </s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : <s-empty-state heading="No tax mappings yet"><s-text slot="subheading">Add one above.</s-text></s-empty-state>}
        </s-section>
      ) : null}

      {tab === "payment" ? (
        <s-section heading="Payment gateway → Odoo journal">
          <s-paragraph>Map each Shopify payment gateway to an Odoo account.journal ID.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_payment" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify gateway" name="gateway" placeholder="e.g. shopify_payments" />
              <s-number-field label="Odoo journal ID" name="odoo_journal_id" placeholder="e.g. 6" />
              <s-checkbox label="Verify in Odoo" name="verify_odoo" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {paymentMappings.length > 0 ? (
            <s-table>
              <s-table-header-row><s-table-header listSlot="primary">Gateway</s-table-header><s-table-header>Odoo journal ID</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
              <s-table-body>
                {paymentMappings.map((m) => (
                  <s-table-row key={m.id}>
                    <s-table-cell>{m.gateway}</s-table-cell><s-table-cell>{String(m.odooJournalId)}</s-table-cell><s-table-cell><s-badge tone={m.enabled ? "success" : "neutral"}>{m.enabled ? "Yes" : "No"}</s-badge></s-table-cell>
                    <s-table-cell><s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="toggle_payment" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{m.enabled ? "Disable" : "Enable"}</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_payment" /><input type="hidden" name="id" value={m.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                    </s-stack></s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : <s-empty-state heading="No payment mappings yet"><s-text slot="subheading">Add one above.</s-text></s-empty-state>}
        </s-section>
      ) : null}

      {tab === "shipping" ? (
        <s-section heading="Shopify shipping method → Odoo carrier">
          <s-paragraph>Map Shopify shipping method handles to Odoo delivery.carrier IDs.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_shipping" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify shipping handle" name="shopify_shipping" placeholder="e.g. standard" />
              <s-number-field label="Odoo carrier ID" name="odoo_carrier_id" placeholder="e.g. 3" />
              <s-checkbox label="Verify in Odoo" name="verify_odoo" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {shippingMappings.length > 0 ? (
            <s-table>
              <s-table-header-row><s-table-header listSlot="primary">Shopify shipping handle</s-table-header><s-table-header>Odoo carrier ID</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
              <s-table-body>
                {shippingMappings.map((m) => (
                  <s-table-row key={m.id}>
                    <s-table-cell>{m.shopifyShippingHandle}</s-table-cell><s-table-cell>{String(m.odooCarrierId)}</s-table-cell><s-table-cell><s-badge tone={m.enabled ? "success" : "neutral"}>{m.enabled ? "Yes" : "No"}</s-badge></s-table-cell>
                    <s-table-cell><s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="toggle_shipping" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{m.enabled ? "Disable" : "Enable"}</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_shipping" /><input type="hidden" name="id" value={m.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                    </s-stack></s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : <s-empty-state heading="No shipping mappings yet"><s-text slot="subheading">Add one above.</s-text></s-empty-state>}
        </s-section>
      ) : null}

      {tab === "location" ? (
        <s-section heading="Shopify location → Odoo warehouse">
          <s-paragraph>Map each Shopify location ID to an Odoo stock.warehouse ID.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_location" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify location ID" name="shopify_location_id" placeholder="gid://shopify/Location/12345" />
              <s-number-field label="Odoo warehouse ID" name="odoo_warehouse_id" placeholder="e.g. 1" />
              <s-checkbox label="Verify in Odoo" name="verify_odoo" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {locationMappings.length > 0 ? (
            <s-table>
              <s-table-header-row><s-table-header listSlot="primary">Shopify location ID</s-table-header><s-table-header>Odoo warehouse ID</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
              <s-table-body>
                {locationMappings.map((m) => (
                  <s-table-row key={m.id}><s-table-cell>{m.shopifyLocationId}</s-table-cell><s-table-cell>{String(m.odooWarehouseId)}</s-table-cell><s-table-cell>{m.enabled ? "Yes" : "No"}</s-table-cell>
                    <s-table-cell><s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="toggle_location" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{m.enabled ? "Disable" : "Enable"}</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_location" /><input type="hidden" name="id" value={m.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                    </s-stack></s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : <s-empty-state heading="No location mappings yet"><s-text slot="subheading">Add one above.</s-text></s-empty-state>}
        </s-section>
      ) : null}

      {tab === "journal" ? (
        <s-section heading="Journal mapping — gateway → Odoo account.journal (A3)">
          <s-paragraph>Distinct journal mapping layer (separate from payment mapping).</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_journal" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Gateway" name="gateway" placeholder="e.g. shopify_payments" />
              <s-number-field label="Odoo journal ID" name="odoo_journal_id" placeholder="e.g. 6" />
              <s-checkbox label="Verify in Odoo" name="verify_odoo" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {journalMappings.length > 0 ? (
            <s-table>
              <s-table-header-row><s-table-header listSlot="primary">Gateway</s-table-header><s-table-header>Odoo journal ID</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
              <s-table-body>
                {journalMappings.map((m) => (
                  <s-table-row key={m.id}><s-table-cell>{m.gateway}</s-table-cell><s-table-cell>{String(m.odooJournalId)}</s-table-cell><s-table-cell><s-badge tone={m.enabled ? "success" : "neutral"}>{m.enabled ? "Yes" : "No"}</s-badge></s-table-cell>
                    <s-table-cell><s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="toggle_journal" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{m.enabled ? "Disable" : "Enable"}</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_journal" /><input type="hidden" name="id" value={m.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                    </s-stack></s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : <s-empty-state heading="No journal mappings yet"><s-text slot="subheading">Add one above.</s-text></s-empty-state>}
        </s-section>
      ) : null}

      {tab === "pricelist" ? (
        <s-section heading="Pricelist mapping — market/catalog → Odoo product.pricelist (A6)">
          <Form method="post">
            <input type="hidden" name="intent" value="save_pricelist" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify market / catalog" name="market_or_catalog" placeholder="e.g. US" />
              <s-number-field label="Odoo pricelist ID" name="odoo_pricelist_id" placeholder="e.g. 1" />
              <s-checkbox label="Verify in Odoo" name="verify_odoo" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {pricelistMappings.length > 0 ? (
            <s-table>
              <s-table-header-row><s-table-header listSlot="primary">Market / catalog</s-table-header><s-table-header>Odoo pricelist ID</s-table-header><s-table-header>Enabled</s-table-header><s-table-header>Actions</s-table-header></s-table-header-row>
              <s-table-body>
                {pricelistMappings.map((m) => (
                  <s-table-row key={m.id}><s-table-cell>{m.marketOrCatalog}</s-table-cell><s-table-cell>{String(m.odooPricelistId)}</s-table-cell><s-table-cell><s-badge tone={m.enabled ? "success" : "neutral"}>{m.enabled ? "Yes" : "No"}</s-badge></s-table-cell>
                    <s-table-cell><s-stack direction="inline" gap="base">
                      <Form method="post"><input type="hidden" name="intent" value="toggle_pricelist" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="enabled" value={m.enabled ? "false" : "true"} /><s-button type="submit" variant="secondary">{m.enabled ? "Disable" : "Enable"}</s-button></Form>
                      <Form method="post"><input type="hidden" name="intent" value="delete_pricelist" /><input type="hidden" name="id" value={m.id} /><s-button type="submit" variant="secondary" tone="critical">Delete</s-button></Form>
                    </s-stack></s-table-cell>
                  </s-table-row>
                ))}
              </s-table-body>
            </s-table>
          ) : <s-empty-state heading="No pricelist mappings yet"><s-text slot="subheading">Add one above.</s-text></s-empty-state>}
        </s-section>
      ) : null}
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

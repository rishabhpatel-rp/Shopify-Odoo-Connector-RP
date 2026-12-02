import type { ActionFunctionArgs, HeadersFunction, LoaderFunctionArgs } from "react-router";
import { Form, useActionData, useLoaderData, useRouteError } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import prisma from "../db.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;

  const [taxMappings, paymentMappings, shippingMappings, locationMappings] = await Promise.all([
    prisma.taxMapping.findMany({ where: { shopId } }),
    prisma.paymentMapping.findMany({ where: { shopId } }),
    prisma.shippingMapping.findMany({ where: { shopId } }),
    prisma.locationMapping.findMany({ where: { shopId } }),
  ]);

  const url = new URL(request.url);
  const tab = url.searchParams.get("tab") ?? "tax";

  return { tab, taxMappings, paymentMappings, shippingMappings, locationMappings };
};

type SaveResult = { ok: true; message: string } | { ok: false; error: string };

export const action = async ({ request }: ActionFunctionArgs): Promise<SaveResult> => {
  const { session } = await authenticate.admin(request);
  const shopId = session.shop;
  const form = await request.formData();
  const intent = String(form.get("intent") ?? "");

  try {
    if (intent === "save_tax") {
      const shopifyTax = String(form.get("shopify_tax") ?? "").trim();
      const odooTaxId = Number(form.get("odoo_tax_id") ?? "0");
      if (!shopifyTax || !odooTaxId) return { ok: false, error: "Shopify tax rate and Odoo tax ID are required." };
      await prisma.taxMapping.upsert({
        where: { shopId_shopifyTaxName: { shopId, shopifyTaxName: shopifyTax } },
        create: { shopId, shopifyTaxName: shopifyTax, odooTaxId, enabled: true },
        update: { odooTaxId },
      });
      return { ok: true, message: `Tax mapping saved: ${shopifyTax} → Odoo tax ${odooTaxId}.` };
    }

    if (intent === "save_payment") {
      const gateway = String(form.get("gateway") ?? "").trim();
      const odooJournalId = Number(form.get("odoo_journal_id") ?? "0");
      if (!gateway || !odooJournalId) return { ok: false, error: "Gateway and Odoo journal ID are required." };
      await prisma.paymentMapping.upsert({
        where: { shopId_gateway: { shopId, gateway } },
        create: { shopId, gateway, odooJournalId, enabled: true },
        update: { odooJournalId },
      });
      return { ok: true, message: `Payment mapping saved: ${gateway} → journal ${odooJournalId}.` };
    }

    if (intent === "save_shipping") {
      const shopifyHandle = String(form.get("shopify_shipping") ?? "").trim();
      const odooCarrierId = Number(form.get("odoo_carrier_id") ?? "0");
      if (!shopifyHandle || !odooCarrierId) return { ok: false, error: "Shipping method and Odoo carrier ID are required." };
      await prisma.shippingMapping.upsert({
        where: { shopId_shopifyShippingHandle: { shopId, shopifyShippingHandle: shopifyHandle } },
        create: { shopId, shopifyShippingHandle: shopifyHandle, odooCarrierId, enabled: true },
        update: { odooCarrierId },
      });
      return { ok: true, message: `Shipping mapping saved: ${shopifyHandle} → carrier ${odooCarrierId}.` };
    }

    if (intent === "save_location") {
      const shopifyLocationId = String(form.get("shopify_location_id") ?? "").trim();
      const odooWarehouseId = Number(form.get("odoo_warehouse_id") ?? "0");
      if (!shopifyLocationId || !odooWarehouseId) return { ok: false, error: "Shopify location ID and Odoo warehouse ID are required." };
      await prisma.locationMapping.upsert({
        where: { shopId_shopifyLocationId: { shopId, shopifyLocationId } },
        create: { shopId, shopifyLocationId, odooWarehouseId, enabled: true },
        update: { odooWarehouseId },
      });
      return { ok: true, message: `Location mapping saved: ${shopifyLocationId} → warehouse ${odooWarehouseId}.` };
    }

    return { ok: false, error: "Unknown intent." };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Save failed." };
  }
};

export default function MappingsPage() {
  const { tab, taxMappings, paymentMappings, shippingMappings, locationMappings } = useLoaderData<typeof loader>();
  const actionData = useActionData<typeof action>();

  return (
    <s-page heading="Mappings">
      {actionData?.ok === true ? (
        <s-banner tone="success">{actionData.message}</s-banner>
      ) : null}
      {actionData?.ok === false ? (
        <s-banner tone="critical">{actionData.error}</s-banner>
      ) : null}

      {/* Tab navigation */}
      <s-stack direction="inline" gap="base">
        {(["tax", "payment", "shipping", "location"] as const).map((t) => (
          <Form key={t} method="get" style={{ display: "inline" }}>
            <input type="hidden" name="tab" value={t} />
            <s-button type="submit" variant={tab === t ? "primary" : "secondary"}>
              {t.charAt(0).toUpperCase() + t.slice(1)}
            </s-button>
          </Form>
        ))}
      </s-stack>

      {/* Tax mappings */}
      {tab === "tax" ? (
        <s-section heading="Tax mappings — Shopify tax rate → Odoo account.tax">
          <s-paragraph>Map each Shopify tax rate name to an Odoo tax ID. Find tax IDs in Odoo → Accounting → Taxes.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_tax" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify tax name" name="shopify_tax" placeholder="e.g. GST 10%" />
              <s-text-field label="Odoo tax ID" name="odoo_tax_id" type="number" placeholder="e.g. 7" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {taxMappings.length > 0 ? (
            <s-data-table
              column-content-types={JSON.stringify(["text", "numeric", "text"])}
              headings={JSON.stringify(["Shopify tax name", "Odoo tax ID", "Enabled"])}
              rows={JSON.stringify(taxMappings.map((m) => [m.shopifyTaxName, String(m.odooTaxId), m.enabled ? "Yes" : "No"]))}
            />
          ) : (
            <s-paragraph>No tax mappings yet. Add one above.</s-paragraph>
          )}
        </s-section>
      ) : null}

      {/* Payment gateway mappings */}
      {tab === "payment" ? (
        <s-section heading="Payment gateway → Odoo journal">
          <s-paragraph>Map each Shopify payment gateway to an Odoo account.journal ID. Find journal IDs in Odoo → Accounting → Journals.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_payment" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify gateway" name="gateway" placeholder="e.g. shopify_payments" />
              <s-text-field label="Odoo journal ID" name="odoo_journal_id" type="number" placeholder="e.g. 6" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {paymentMappings.length > 0 ? (
            <s-data-table
              column-content-types={JSON.stringify(["text", "numeric", "text"])}
              headings={JSON.stringify(["Gateway", "Odoo journal ID", "Enabled"])}
              rows={JSON.stringify(paymentMappings.map((m) => [m.gateway, String(m.odooJournalId), m.enabled ? "Yes" : "No"]))}
            />
          ) : (
            <s-paragraph>No payment mappings yet. Add one above.</s-paragraph>
          )}
        </s-section>
      ) : null}

      {/* Shipping method mappings */}
      {tab === "shipping" ? (
        <s-section heading="Shopify shipping method → Odoo carrier">
          <s-paragraph>Map Shopify shipping method handles to Odoo delivery.carrier IDs. Find carrier IDs in Odoo → Inventory → Configuration → Delivery Methods.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_shipping" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify shipping handle" name="shopify_shipping" placeholder="e.g. standard" />
              <s-text-field label="Odoo carrier ID" name="odoo_carrier_id" type="number" placeholder="e.g. 3" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {shippingMappings.length > 0 ? (
            <s-data-table
              column-content-types={JSON.stringify(["text", "numeric", "text"])}
              headings={JSON.stringify(["Shopify shipping handle", "Odoo carrier ID", "Enabled"])}
              rows={JSON.stringify(shippingMappings.map((m) => [m.shopifyShippingHandle, String(m.odooCarrierId), m.enabled ? "Yes" : "No"]))}
            />
          ) : (
            <s-paragraph>No shipping mappings yet. Add one above.</s-paragraph>
          )}
        </s-section>
      ) : null}

      {/* Location mappings */}
      {tab === "location" ? (
        <s-section heading="Shopify location → Odoo warehouse">
          <s-paragraph>Map each Shopify location ID to an Odoo stock.warehouse ID. Find location IDs in your Shopify Admin → Settings → Locations and warehouse IDs in Odoo → Inventory → Configuration → Warehouses.</s-paragraph>
          <Form method="post">
            <input type="hidden" name="intent" value="save_location" />
            <s-stack direction="inline" gap="base">
              <s-text-field label="Shopify location ID" name="shopify_location_id" placeholder="gid://shopify/Location/12345" />
              <s-text-field label="Odoo warehouse ID" name="odoo_warehouse_id" type="number" placeholder="e.g. 1" />
              <s-button type="submit" variant="primary">Add mapping</s-button>
            </s-stack>
          </Form>
          {locationMappings.length > 0 ? (
            <s-data-table
              column-content-types={JSON.stringify(["text", "numeric", "text"])}
              headings={JSON.stringify(["Shopify location ID", "Odoo warehouse ID", "Enabled"])}
              rows={JSON.stringify(locationMappings.map((m) => [m.shopifyLocationId, String(m.odooWarehouseId), m.enabled ? "Yes" : "No"]))}
            />
          ) : (
            <s-paragraph>No location mappings yet. Add one above.</s-paragraph>
          )}
        </s-section>
      ) : null}
    </s-page>
  );
}

export function ErrorBoundary() {
  return boundary.error(useRouteError());
}

export const headers: HeadersFunction = (headersArgs) => boundary.headers(headersArgs);

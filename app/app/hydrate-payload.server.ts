/**
 * Reconstruct full handler payloads for manual/schedule/retry jobs that only carry ids.
 * Webhooks already carry raw bodies and are adapted in dispatchSyncJobBody.
 */
import { connect, decryptOdooCredentials } from "@shopify-odoo/odoo-client";
import {
  shopifyProductViewFromWebhook,
  shopifyOrderViewFromWebhook,
  shopifyCustomerViewFromWebhook,
  type SyncQueueJobBody,
} from "@shopify-odoo/sync";
import { unauthenticated } from "./shopify.server";
import prisma from "./db.server";
import { findEntityLink } from "./persistence.server";

async function resolveOdooStoredConnection(shopId: string) {
  const row = await prisma.odooConnection.findFirst({ where: { shopId, status: "ok" }, orderBy: { updatedAt: "desc" } });
  if (!row) return null;
  return { shopId: row.shopId, url: row.url, db: row.db, username: row.username, apiKeyEnc: row.apiKeyEnc };
}

const PRODUCT_QUERY = `#graphql
query ProductForHydrate($id: ID!) {
  product(id: $id) {
    id
    title
    handle
    vendor
    productType
    status
    variants(first: 100) {
      nodes {
        id
        title
        sku
        price
        selectedOptions { name value }
      }
    }
  }
}`;

const ORDER_QUERY = `#graphql
query OrderForHydrate($id: ID!) {
  order(id: $id) {
    id
    name
    email
    note
    displayFinancialStatus
    totalPriceSet { shopMoney { amount currencyCode } }
    totalTaxSet { shopMoney { amount } }
    totalShippingPriceSet { shopMoney { amount } }
    totalDiscountsSet { shopMoney { amount } }
    customer { firstName lastName }
    shippingLines(first: 5) { nodes { title } }
    lineItems(first: 100) {
      nodes {
        title
        quantity
        sku
        originalUnitPriceSet { shopMoney { amount } }
        taxLines { title }
      }
    }
  }
}`;

const CUSTOMER_QUERY = `#graphql
query CustomerForHydrate($id: ID!) {
  customer(id: $id) {
    id
    firstName
    lastName
    email
    phone
    defaultAddress {
      company
      address1
      address2
      city
      province
      zip
      countryCodeV2
      phone
    }
  }
}`;

function asGid(entity: "Product" | "Order" | "Customer", raw: string): string {
  if (raw.startsWith("gid://")) return raw;
  return `gid://shopify/${entity}/${raw}`;
}

function moneyAmount(set: { shopMoney?: { amount?: string; currencyCode?: string } } | null | undefined): string {
  return set?.shopMoney?.amount ?? "0";
}

/** Hydrate SyncQueueJobBody.payload so entity handlers receive full views. */
export async function hydrateSyncJobPayload(body: SyncQueueJobBody, shopId: string): Promise<SyncQueueJobBody> {
  try {
    const payload = (body.payload && typeof body.payload === "object" && !Array.isArray(body.payload)
      ? { ...body.payload }
      : {}) as Record<string, unknown>;
    if (body.source === "webhook") return body;

    const direction = String(payload["direction"] ?? body.direction ?? "shopify_to_odoo");
    payload["direction"] = direction;

    if (body.entityType === "product") {
      return hydrateProduct(body, shopId, payload, direction);
    }
    if (body.entityType === "order") {
      return hydrateOrder(body, shopId, payload);
    }
    if (body.entityType === "customer") {
      return hydrateCustomer(body, shopId, payload, direction);
    }
    return { ...body, payload, direction: direction as SyncQueueJobBody["direction"] };
  } catch (err) {
    console.warn(JSON.stringify({
      level: "warn",
      shopId,
      message: "payload hydration failed; using original",
      error: err instanceof Error ? err.message : String(err),
    }));
    return body;
  }
}

async function hydrateProduct(
  body: SyncQueueJobBody,
  shopId: string,
  payload: Record<string, unknown>,
  direction: string,
): Promise<SyncQueueJobBody> {
  if (direction === "shopify_to_odoo" || direction === "bidirectional") {
    if (!payload["shopifyProduct"]) {
      const gid = asGid("Product", String(payload["shopifyGid"] ?? body.entityId));
      const { admin } = await unauthenticated.admin(shopId);
      const res = await admin.graphql(PRODUCT_QUERY, { variables: { id: gid } });
      const json = (await res.json()) as {
        data?: { product?: Record<string, unknown> | null };
        errors?: Array<{ message: string }>;
      };
      if (json.errors?.length) {
        throw new Error(`E_SHOPIFY_PRODUCT_HYDRATE: ${json.errors.map((e) => e.message).join("; ")}`);
      }
      const p = json.data?.product;
      if (!p) throw new Error(`E_SHOPIFY_PRODUCT_HYDRATE: product not found ${gid}`);
      const variants = ((p["variants"] as { nodes?: Array<Record<string, unknown>> })?.nodes ?? []).map((v) => ({
        title: String(v["title"] ?? ""),
        sku: v["sku"] != null ? String(v["sku"]) : null,
        price: String(v["price"] ?? "0"),
        option1: Array.isArray(v["selectedOptions"]) ? (v["selectedOptions"] as Array<{ value?: string }>)[0]?.value : undefined,
        option2: Array.isArray(v["selectedOptions"]) ? (v["selectedOptions"] as Array<{ value?: string }>)[1]?.value : undefined,
        option3: Array.isArray(v["selectedOptions"]) ? (v["selectedOptions"] as Array<{ value?: string }>)[2]?.value : undefined,
      }));
      const options = ((p["variants"] as { nodes?: Array<Record<string, unknown>> })?.nodes?.[0]?.["selectedOptions"] as Array<{ name?: string }> | undefined)?.map((o, i) => ({
        name: o.name ?? `Option ${i + 1}`,
      })) ?? [];
      // Adapt GraphQL shape into webhook-compatible raw for existing view mapper.
      const raw = {
        title: p["title"],
        handle: p["handle"],
        vendor: p["vendor"],
        product_type: p["productType"],
        status: String(p["status"] ?? "ACTIVE").toLowerCase(),
        variants,
        options,
        admin_graphql_api_id: gid,
      };
      const link = await findEntityLink(shopId, "product", body.entityId);
      const view = shopifyProductViewFromWebhook(raw as Record<string, unknown>);
      if (link?.odooId) {
        const n = Number(link.odooId);
        if (Number.isFinite(n)) view.odooId = n;
      }
      payload["shopifyProduct"] = view;
      payload["shopifyProductGid"] = gid;
      payload["direction"] = "shopify_to_odoo";
    }
    return { ...body, direction: "shopify_to_odoo", payload };
  }

  // odoo_to_shopify
  if (!payload["odooTemplate"]) {
    const link = await findEntityLink(shopId, "product", body.entityId);
    const odooId = (payload["odooId"] != null ? String(payload["odooId"]) : undefined) ?? link?.odooId;
    if (!odooId) throw new Error("E_PRODUCT_HYDRATE: missing odooId for odoo_to_shopify");
    const stored = await resolveOdooStoredConnection(shopId);
    if (!stored) throw new Error("E_ODOO_CONFIG: no Odoo connection");
    const creds = decryptOdooCredentials(stored);
    const { transport } = await connect({ url: creds.url, db: creds.db, username: creds.username, apiKey: creds.apiKey });
    const tmpl = await transport.searchRead("product.template", { domain: [["id", "=", Number(odooId)]], fields: [], limit: 1 });
    const variants = await transport.searchRead("product.product", { domain: [["product_tmpl_id", "=", Number(odooId)]], fields: [], limit: 200 });
    if (!tmpl[0]) throw new Error(`E_PRODUCT_HYDRATE: Odoo template ${odooId} not found`);
    payload["odooTemplate"] = tmpl[0];
    payload["odooVariants"] = variants;
    payload["direction"] = "odoo_to_shopify";
  }
  return { ...body, direction: "odoo_to_shopify", payload };
}

async function hydrateOrder(
  body: SyncQueueJobBody,
  shopId: string,
  payload: Record<string, unknown>,
): Promise<SyncQueueJobBody> {
  // Orders are Shopify→Odoo only.
  payload["direction"] = "shopify_to_odoo";
  if (payload["shopifyOrder"]) {
    return { ...body, direction: "shopify_to_odoo", payload };
  }
  const gid = asGid("Order", String(payload["shopifyGid"] ?? body.entityId));
  const { admin } = await unauthenticated.admin(shopId);
  const res = await admin.graphql(ORDER_QUERY, { variables: { id: gid } });
  const json = (await res.json()) as {
    data?: { order?: Record<string, unknown> | null };
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length) {
    throw new Error(`E_SHOPIFY_ORDER_HYDRATE: ${json.errors.map((e) => e.message).join("; ")}`);
  }
  const o = json.data?.order;
  if (!o) throw new Error(`E_SHOPIFY_ORDER_HYDRATE: order not found ${gid} (protected customer data may block reads)`);

  const lineNodes = ((o["lineItems"] as { nodes?: Array<Record<string, unknown>> })?.nodes ?? []);
  const shipNodes = ((o["shippingLines"] as { nodes?: Array<Record<string, unknown>> })?.nodes ?? []);
  const cust = (o["customer"] ?? {}) as Record<string, unknown>;
  const money = o["totalPriceSet"] as { shopMoney?: { amount?: string; currencyCode?: string } } | undefined;
  const raw = {
    name: o["name"],
    email: o["email"],
    note: o["note"],
    financial_status: String(o["displayFinancialStatus"] ?? "").toLowerCase(),
    total_price: moneyAmount(money),
    currency: money?.shopMoney?.currencyCode ?? "USD",
    total_tax: moneyAmount(o["totalTaxSet"] as never),
    total_shipping_price: moneyAmount(o["totalShippingPriceSet"] as never),
    total_discounts: moneyAmount(o["totalDiscountsSet"] as never),
    customer: { first_name: cust["firstName"], last_name: cust["lastName"] },
    shipping_lines: shipNodes.map((s) => ({ title: s["title"] })),
    line_items: lineNodes.map((li) => ({
      title: li["title"],
      quantity: li["quantity"],
      sku: li["sku"],
      price: moneyAmount(li["originalUnitPriceSet"] as never),
      tax_lines: Array.isArray(li["taxLines"]) ? (li["taxLines"] as Array<{ title?: string }>).map((t) => ({ title: t.title })) : [],
    })),
    admin_graphql_api_id: gid,
  };
  const shopifyOrder = shopifyOrderViewFromWebhook(raw as Record<string, unknown>);
  const paid = shopifyOrder.financialStatus.toLowerCase() === "paid";
  payload["shopifyOrder"] = shopifyOrder;
  payload["shopifyOrderGid"] = gid;
  payload["paid"] = paid;
  payload["operation"] = paid ? "paid" : "update";
  return { ...body, direction: "shopify_to_odoo", payload };
}

async function hydrateCustomer(
  body: SyncQueueJobBody,
  shopId: string,
  payload: Record<string, unknown>,
  direction: string,
): Promise<SyncQueueJobBody> {
  if (direction !== "shopify_to_odoo" && direction !== "bidirectional") {
    return { ...body, payload };
  }
  payload["direction"] = "shopify_to_odoo";
  if (payload["shopifyCustomer"]) return { ...body, direction: "shopify_to_odoo", payload };

  const gid = asGid("Customer", String(payload["shopifyGid"] ?? body.entityId));
  const { admin } = await unauthenticated.admin(shopId);
  const res = await admin.graphql(CUSTOMER_QUERY, { variables: { id: gid } });
  const json = (await res.json()) as {
    data?: { customer?: Record<string, unknown> | null };
    errors?: Array<{ message: string }>;
  };
  if (json.errors?.length) {
    throw new Error(`E_SHOPIFY_CUSTOMER_HYDRATE: ${json.errors.map((e) => e.message).join("; ")}`);
  }
  const c = json.data?.customer;
  if (!c) throw new Error(`E_SHOPIFY_CUSTOMER_HYDRATE: customer not found ${gid}`);
  const addr = (c["defaultAddress"] ?? {}) as Record<string, unknown>;
  const raw = {
    first_name: c["firstName"],
    last_name: c["lastName"],
    email: c["email"],
    phone: c["phone"] ?? addr["phone"],
    default_address: {
      company: addr["company"],
      address1: addr["address1"],
      address2: addr["address2"],
      city: addr["city"],
      province: addr["province"],
      zip: addr["zip"],
      country_code: addr["countryCodeV2"],
      phone: addr["phone"],
    },
    admin_graphql_api_id: gid,
  };
  const view = shopifyCustomerViewFromWebhook(raw as Record<string, unknown>);
  const link = await findEntityLink(shopId, "customer", body.entityId);
  if (link?.odooId) {
    const n = Number(link.odooId);
    if (Number.isFinite(n)) view.odooId = n;
  }
  payload["shopifyCustomer"] = view;
  payload["shopifyCustomerGid"] = gid;
  return { ...body, direction: "shopify_to_odoo", payload };
}

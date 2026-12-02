import type { ProductSyncPayload } from "./handlers/products.js";
import type { CustomerSyncPayload } from "./handlers/customers.js";
import type { InventorySyncPayload } from "./handlers/inventory.js";
import type { ShopifyProductView, ShopifyCustomerView, ShopifyInventoryView, ShopifyOrderView } from "./mapping.js";
import type { OrderSyncPayload } from "./handlers/orders.js";
import type { SyncEntityType } from "./handlers/types.js";

/** W1/W2/W3: adapt a raw Shopify webhook payload to the entity handler payload. */
export function adaptWebhookPayload(entityType: SyncEntityType, raw: Record<string, unknown>): unknown {
  switch (entityType) {
    case "product": return productPayloadFromWebhook(raw);
    case "customer": return customerPayloadFromWebhook(raw);
    case "inventory": return inventoryPayloadFromWebhook(raw);
    case "order": return orderPayloadFromWebhook(raw);
    default: return raw; // refund/fulfillment/etc: handler-specific shaping (W5-W6)
  }
}

function gid(kind: string, raw: Record<string, unknown>): string | null {
  if (raw["admin_graphql_api_id"]) return s(raw["admin_graphql_api_id"]);
  if (raw["id"] != null) return `gid://shopify/${kind}/${s(raw["id"])}`;
  return null;
}

function s(v: unknown, d = ""): string { return typeof v === "string" ? v : v == null ? d : String(v); }

function productStatus(raw: string): ShopifyProductView["status"] {
  const x = raw.toLowerCase();
  if (x === "active") return "ACTIVE";
  if (x === "archived") return "ARCHIVED";
  return "DRAFT";
}

export function shopifyProductViewFromWebhook(raw: Record<string, unknown>): ShopifyProductView {
  const options = Array.isArray(raw["options"]) ? (raw["options"] as Array<Record<string, unknown>>) : [];
  const variants = Array.isArray(raw["variants"]) ? (raw["variants"] as Array<Record<string, unknown>>) : [];
  const title = s(raw["title"]);
  return {
    title,
    handle: s(raw["handle"]),
    vendor: s(raw["vendor"]),
    productType: s(raw["product_type"] ?? raw["productType"]),
    status: productStatus(s(raw["status"], "active")),
    sku: raw["sku"] ? s(raw["sku"]) : null,
    price: s(raw["price"], "0"),
    currencyCode: s(raw["currency_code"] ?? raw["currencyCode"], "USD"),
    variants: variants.map((v) => ({
      title: s(v["title"]),
      sku: v["sku"] ? s(v["sku"]) : null,
      price: s(v["price"], "0"),
      selectedOptions: options.map((o, i) => ({ name: s(o["name"]), value: s(v[`option${i + 1}`] ?? "") })).filter((o) => o.value !== ""),
    })),
    odooId: null,
    odooModel: "product.template",
  };
}

function productPayloadFromWebhook(raw: Record<string, unknown>): ProductSyncPayload {
  return {
    direction: "shopify_to_odoo",
    shopifyProduct: shopifyProductViewFromWebhook(raw),
    ...(gid("Product", raw) ? { shopifyProductGid: gid("Product", raw)! } : {}),
  };
}

export function shopifyCustomerViewFromWebhook(raw: Record<string, unknown>): ShopifyCustomerView {
  const addr = (raw["default_address"] ?? raw["defaultAddress"]) as Record<string, unknown> | undefined;
  return {
    firstName: s(raw["first_name"] ?? raw["firstName"]),
    lastName: s(raw["last_name"] ?? raw["lastName"]),
    email: raw["email"] ? s(raw["email"]) : null,
    phone: raw["phone"] ? s(raw["phone"]) : null,
    company: addr?.["company"] ? s(addr["company"]) : null,
    odooId: null,
    odooModel: "res.partner",
  };
}

function customerPayloadFromWebhook(raw: Record<string, unknown>): CustomerSyncPayload {
  return {
    direction: "shopify_to_odoo",
    shopifyCustomer: shopifyCustomerViewFromWebhook(raw),
    ...(gid("Customer", raw) ? { shopifyCustomerGid: gid("Customer", raw)! } : {}),
  };
}

function inventoryPayloadFromWebhook(raw: Record<string, unknown>): InventorySyncPayload {
  const level: ShopifyInventoryView = {
    inventoryItemSku: null,
    locationName: s(raw["location_name"] ?? raw["locationName"], ""),
    available: Number(raw["available"] ?? raw["available_quantity"] ?? 0) || 0,
    odooModel: "stock.quant",
    odooWarehouse: s(raw["location_name"] ?? raw["locationName"], ""),
  };
  const item = raw["inventory_item_id"] ?? raw["inventoryItemId"];
  const loc = raw["location_id"] ?? raw["locationId"];
  return {
    direction: "shopify_to_odoo",
    shopifyLevel: level,
    ...(item != null ? { inventoryItemGid: `gid://shopify/InventoryItem/${s(item)}` } : {}),
    ...(loc != null ? { locationGid: `gid://shopify/Location/${s(loc)}` } : {}),
  };
}

export function shopifyOrderViewFromWebhook(raw: Record<string, unknown>): ShopifyOrderView {
  const lineItems = Array.isArray(raw["line_items"] ?? raw["lineItems"]) ? (raw["line_items"] ?? raw["lineItems"]) as Array<Record<string, unknown>> : [];
  const cust = (raw["customer"] ?? {}) as Record<string, unknown>;
  const customerName = [s(cust["first_name"] ?? cust["firstName"]), s(cust["last_name"] ?? cust["lastName"])].filter(Boolean).join(" ").trim() || null;
  return {
    name: s(raw["name"] ?? raw["order_number"] ?? raw["id"]),
    email: raw["email"] ? s(raw["email"]) : null,
    totalPrice: s(raw["total_price"] ?? raw["totalPrice"], "0"),
    currencyCode: s(raw["currency"] ?? raw["currencyCode"], "USD"),
    lineItems: lineItems.map((li) => ({ title: s(li["title"]), quantity: Number(li["quantity"] ?? 1) || 1, price: s(li["price"], "0"), sku: li["sku"] ? s(li["sku"]) : null })),
    customerName,
    odooId: null,
    odooModel: "sale.order",
    financialStatus: s(raw["financial_status"] ?? raw["financialStatus"]),
    note: raw["note"] ? s(raw["note"]) : null,
    // R6 real totals.
    totalTax: s(raw["total_tax"] ?? raw["totalTax"], "0"),
    totalShipping: s(raw["total_shipping_price"] ?? raw["totalShippingPrice"] ?? raw["total_shipping"] ?? raw["totalShipping"], "0"),
    totalDiscount: s(raw["total_discounts"] ?? raw["totalDiscounts"] ?? raw["total_discount"] ?? raw["totalDiscount"], "0"),
    shippingTitle: shippingTitle(raw),
    taxNames: taxNames(raw),
    gateway: raw["gateway"] ? s(raw["gateway"]) : (raw["payment_gateway_names"] ? s((raw["payment_gateway_names"] as unknown[])[0]) : null),
  };
}

function shippingTitle(raw: Record<string, unknown>): string | null {
  const lines = Array.isArray(raw["shipping_lines"] ?? raw["shippingLines"]) ? (raw["shipping_lines"] ?? raw["shippingLines"]) as Array<Record<string, unknown>> : [];
  if (lines.length === 0) return null;
  return s(lines[0]?.["title"] ?? lines[0]?.["name"], "Shipping") || "Shipping";
}

function taxNames(raw: Record<string, unknown>): string[] {
  const out = new Set<string>();
  const lines = Array.isArray(raw["line_items"] ?? raw["lineItems"]) ? (raw["line_items"] ?? raw["lineItems"]) as Array<Record<string, unknown>> : [];
  for (const li of lines) {
    const tl = Array.isArray(li["tax_lines"] ?? li["taxLines"]) ? (li["tax_lines"] ?? li["taxLines"]) as Array<Record<string, unknown>> : [];
    for (const t of tl) { const n = s(t["title"] ?? t["name"]); if (n) out.add(n); }
  }
  const orderTax = Array.isArray(raw["tax_lines"] ?? raw["taxLines"]) ? (raw["tax_lines"] ?? raw["taxLines"]) as Array<Record<string, unknown>> : [];
  for (const t of orderTax) { const n = s(t["title"] ?? t["name"]); if (n) out.add(n); }
  return [...out];
}

function orderPayloadFromWebhook(raw: Record<string, unknown>): OrderSyncPayload {
  const shopifyOrder = shopifyOrderViewFromWebhook(raw);
  const paid = shopifyOrder.financialStatus.toLowerCase() === "paid";
  return {
    direction: "shopify_to_odoo",
    shopifyOrder,
    paid,
    ...(gid("Order", raw) ? { shopifyOrderGid: gid("Order", raw)! } : {}),
  };
}

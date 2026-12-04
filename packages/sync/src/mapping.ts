import type { OdooRecord } from "@shopify-odoo/odoo-client";

export interface ShopifyProductView {
  title: string;
  handle: string;
  vendor: string;
  productType: string;
  status: "ACTIVE" | "ARCHIVED" | "DRAFT";
  sku: string | null;
  price: string;
  currencyCode: string;
  variants: Array<{ title: string; sku: string | null; price: string; selectedOptions: Array<{ name: string; value: string }> }>;
  odooId: number | null;
  odooModel: "product.template";
}

export interface ShopifyInventoryView {
  inventoryItemSku: string | null;
  locationName: string;
  available: number;
  odooModel: "stock.quant";
  odooWarehouse: string;
}

export interface ShopifyCustomerAddress {
  address1: string | null;
  address2: string | null;
  city: string | null;
  province: string | null;
  zip: string | null;
  countryCode: string | null;
  phone: string | null;
}

export interface ShopifyCustomerView {
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  /** Default address (Wave D3.3). */
  address?: ShopifyCustomerAddress | null;
  odooId: number | null;
  odooModel: "res.partner";
}

export interface ShopifyOrderView {
  name: string;
  email: string | null;
  totalPrice: string;
  currencyCode: string;
  lineItems: Array<{ title: string; quantity: number; price: string; sku: string | null }>;
  customerName: string | null;
  odooId: number | null;
  odooModel: "sale.order";
  financialStatus: string;
  note: string | null;
  /** R6: real totals (string decimal). */
  totalTax?: string;
  totalShipping?: string;
  totalDiscount?: string;
  shippingTitle?: string | null;
  /** R6: shopify tax names for TaxMapping match. */
  taxNames?: string[];
  /** R6: payment gateway for PaymentMapping. */
  gateway?: string | null;
}

function s(v: unknown, fallback = ""): string {
  return typeof v === "string" ? v : v == null ? fallback : String(v);
}
function sOrNull(v: unknown): string | null {
  return typeof v === "string" ? v : v == null ? null : String(v);
}
function n(v: unknown, fallback = 0): number {
  return typeof v === "number" ? v : fallback;
}
function num(v: unknown, fallback = 0): number {
  const x = typeof v === "number" ? v : Number(v);
  return Number.isFinite(x) ? x : fallback;
}

function slugify(t: string): string {
  return t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}

export function odooProductToShopify(tmpl: OdooRecord, variants: OdooRecord[] = [], currencyCode = "USD"): ShopifyProductView {
  const name = s(tmpl["name"]);
  const sku = tmpl["default_code"] ? s(tmpl["default_code"]) : null;
  const saleOk = tmpl["sale_ok"] !== false;
  const active = tmpl["active"] !== false;
  const status: ShopifyProductView["status"] = !active ? "ARCHIVED" : saleOk ? "ACTIVE" : "DRAFT";
  const price = num(tmpl["list_price"]).toFixed(2);
  const vlist = variants.length > 0 ? variants : [{}];
  return {
    title: name,
    handle: slugify(name || sku || "product"),
    vendor: s(tmpl["x_vendor"], s(tmpl["vendor"], "")),
    productType: s(tmpl["categ_id"] && Array.isArray(tmpl["categ_id"]) ? (tmpl["categ_id"] as unknown[])[1] : tmpl["type"], ""),
    status,
    sku,
    price,
    currencyCode,
    variants: vlist.map((v) => ({
      title: s(v["name"], name),
      sku: v["default_code"] ? s(v["default_code"]) : sku,
      price: num(v["list_price"] ?? v["price_extra"] ?? tmpl["list_price"]).toFixed(2),
      selectedOptions: [],
    })),
    odooId: typeof tmpl["id"] === "number" ? tmpl["id"] : null,
    odooModel: "product.template",
  };
}

export function odooStockToShopifyInventory(quant: OdooRecord, locationName = "Main Warehouse"): ShopifyInventoryView {
  return {
    inventoryItemSku: quant["product_id"] && Array.isArray(quant["product_id"]) ? sOrNull((quant["product_id"] as unknown[])[1]) : null,
    locationName,
    available: Math.max(0, n(quant["available_quantity"] ?? quant["quantity"])),
    odooModel: "stock.quant",
    odooWarehouse: locationName,
  };
}

export function odooPartnerToShopifyCustomer(partner: OdooRecord): ShopifyCustomerView {
  const name = s(partner["name"]);
  const [firstName, ...rest] = name.split(/\s+/);
  return {
    firstName: firstName ?? name,
    lastName: rest.join(" "),
    email: partner["email"] ? s(partner["email"]) : null,
    phone: partner["phone"] ? s(partner["phone"]) : partner["mobile"] ? s(partner["mobile"]) : null,
    company: partner["is_company"] ? name : partner["commercial_company_name"] ? s(partner["commercial_company_name"]) : null,
    address: {
      address1: partner["street"] ? s(partner["street"]) : null,
      address2: partner["street2"] ? s(partner["street2"]) : null,
      city: partner["city"] ? s(partner["city"]) : null,
      province: null,
      zip: partner["zip"] ? s(partner["zip"]) : null,
      countryCode: null,
      phone: partner["phone"] ? s(partner["phone"]) : null,
    },
    odooId: typeof partner["id"] === "number" ? partner["id"] : null,
    odooModel: "res.partner",
  };
}

export function odooOrderToShopifyOrder(order: OdooRecord, lines: OdooRecord[] = [], currencyCode = "USD"): ShopifyOrderView {
  const partnerName = order["partner_id"] && Array.isArray(order["partner_id"]) ? s((order["partner_id"] as unknown[])[1]) : null;
  return {
    name: s(order["name"]),
    email: order["email"] ? s(order["email"]) : null,
    totalPrice: num(order["amount_total"]).toFixed(2),
    currencyCode: order["currency_id"] && Array.isArray(order["currency_id"]) ? s((order["currency_id"] as unknown[])[1], currencyCode) : currencyCode,
    lineItems: lines.map((l) => ({
      title: l["product_id"] && Array.isArray(l["product_id"]) ? s((l["product_id"] as unknown[])[1]) : s(l["name"]),
      quantity: n(l["product_uom_qty"]),
      price: num(l["price_unit"]).toFixed(2),
      sku: l["product_id"] && Array.isArray(l["product_id"]) ? sOrNull((l["product_id"] as unknown[])[1]) : null,
    })),
    customerName: partnerName,
    odooId: typeof order["id"] === "number" ? order["id"] : null,
    odooModel: "sale.order",
    financialStatus: s(order["invoice_status"], "pending"),
    note: order["note"] ? s(order["note"]) : null,
  };
}

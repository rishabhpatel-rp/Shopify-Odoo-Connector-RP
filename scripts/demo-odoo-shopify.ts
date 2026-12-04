import { MockOdoo } from "../tests/integration/mock-odoo.js";
import { connect } from "@shopify-odoo/odoo-client";
import { odooOrderToShopifyOrder, odooPartnerToShopifyCustomer, odooProductToShopify, odooStockToShopifyInventory } from "@shopify-odoo/sync";

const bold = (s: string) => `\x1b[1m${s}\x1b[0m`;

async function main(): Promise<void> {
  const mock = new MockOdoo({
    version: "18.0",
    versionInfo: [18, 0, 0, "final", 0],
    apiKey: "demo",
    db: "demo",
    records: {
      "product.template": [
        { id: 11, name: "Connector T-Shirt", default_code: "SHIRT", list_price: 19.99, sale_ok: true, active: true, type: "product" },
        { id: 12, name: "Connector Mug", default_code: "MUG", list_price: 9.99, sale_ok: true, active: true, type: "product" },
      ],
      "product.product": [
        { id: 101, name: "Connector T-Shirt [S]", default_code: "SHIRT-S", list_price: 19.99, product_tmpl_id: [11, "Connector T-Shirt"] },
        { id: 102, name: "Connector T-Shirt [M]", default_code: "SHIRT-M", list_price: 19.99, product_tmpl_id: [11, "Connector T-Shirt"] },
      ],
      "stock.quant": [
        { id: 201, product_id: [101, "Connector T-Shirt [S]"], quantity: 7, available_quantity: 7, reserved_quantity: 0 },
        { id: 202, product_id: [102, "Connector T-Shirt [M]"], quantity: 3, available_quantity: 3, reserved_quantity: 0 },
      ],
      "res.partner": [{ id: 5, name: "Acme Corp", email: "buyer@acme.example", phone: "+1-555-0100", is_company: true, customer_rank: 1 }],
      "sale.order": [{ id: 301, name: "S00001", partner_id: [5, "Acme Corp"], amount_total: 39.98, invoice_status: "to invoice", client_order_ref: "SHOPIFY-1001", currency_id: [1, "USD"] }],
      "sale.order.line": [{ id: 401, order_id: [301, "S00001"], product_id: [101, "Connector T-Shirt [S]"], name: "Connector T-Shirt", product_uom_qty: 2, price_unit: 19.99 }],
    },
  });

  const url = await mock.start();
  console.log(bold("=== Phase-0 demo: Odoo <-> Shopify connector ==="));
  console.log("HONEST NOTE: no Docker + no Shopify dev-store credentials in this sandbox.");
  console.log("Showing the connector reading Odoo via my Odoo transport + mapping to Shopify-ready payloads,");
  console.log("with a mock Shopify sink. Real flow: `make demo-env` (Docker Odoo 16-19) + connected Shopify store.");
  console.log("");

  try {
    const { transport, capabilities } = await connect({ url, db: "demo", username: "u", apiKey: "demo" });
    console.log(bold("1) Odoo connection (my odoo-client)"));
    console.log(JSON.stringify({ url, version: capabilities.version, major: capabilities.major, adapter: capabilities.adapter, externalApiAvailable: capabilities.externalApiAvailable }, null, 2));

    const templates = await transport.searchRead("product.template", { fields: ["id", "name", "default_code", "list_price", "sale_ok", "active", "type"], limit: 50 });
    const variants = await transport.searchRead("product.product", { fields: ["id", "name", "default_code", "list_price", "product_tmpl_id"], limit: 50 });
    const quants = await transport.searchRead("stock.quant", { fields: ["id", "product_id", "quantity", "available_quantity", "reserved_quantity"], limit: 50 });
    const partners = await transport.searchRead("res.partner", { fields: ["id", "name", "email", "phone", "is_company"], domain: [["customer_rank", ">", 0]], limit: 50 });
    const orders = await transport.searchRead("sale.order", { fields: ["id", "name", "partner_id", "amount_total", "invoice_status", "currency_id"], limit: 50 });
    const orderLines = await transport.searchRead("sale.order.line", { fields: ["id", "order_id", "product_id", "name", "product_uom_qty", "price_unit"], limit: 50 });

    console.log("");
    console.log(bold("2) Odoo seed data (read via search_read)"));
    console.log("product.template:", JSON.stringify(templates, null, 1));
    console.log("stock.quant:", JSON.stringify(quants, null, 1));
    console.log("res.partner (customers):", JSON.stringify(partners, null, 1));
    console.log("sale.order:", JSON.stringify(orders, null, 1));

    console.log("");
    console.log(bold("3) Mapped to Shopify (what shows in Shopify after sync)"));
    const shopifyProducts = templates.map((t) => odooProductToShopify(t, variants.filter((v) => Array.isArray(v["product_tmpl_id"]) && (v["product_tmpl_id"] as unknown[])[0] === t["id"]), "USD"));
    console.log("Products (Odoo -> Shopify):", JSON.stringify(shopifyProducts, null, 1));
    const shopifyInventory = quants.map((q) => odooStockToShopifyInventory(q, "Main Warehouse"));
    console.log("Inventory levels (Odoo -> Shopify):", JSON.stringify(shopifyInventory, null, 1));
    const shopifyCustomers = partners.map(odooPartnerToShopifyCustomer);
    console.log("Customers (Odoo -> Shopify):", JSON.stringify(shopifyCustomers, null, 1));
    const firstOrder = orders[0];
    const shopifyOrder = firstOrder ? odooOrderToShopifyOrder(firstOrder, orderLines.filter((l) => Array.isArray(l["order_id"]) && (l["order_id"] as unknown[])[0] === firstOrder["id"]), "USD") : null;
    console.log("Order (Odoo sale.order -> Shopify-ready; orders are Shopify-master reverse direction O14 writeback shown too):", JSON.stringify(shopifyOrder, null, 1));

    console.log("");
    console.log(bold("4) Loop prevention + linkage (section 9)"));
    console.log("EntityLink would record: { shopId, entity, shopifyId, odooModel, odooId, lastWrittenBy, hashShopify, hashOdoo }; our writes set lastWrittenBy and drop self-events.");
    console.log("");
    console.log(bold("Demo complete. Full two-way sync engine: Phase 4 (products/matching) + Phase 5 (inventory/orders/fulfillment/customers)."));
  } finally {
    await mock.stop();
  }
}

void main();

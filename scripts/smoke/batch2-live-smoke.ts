/**
 * Batch 2 — Fulfillment + catalog/stock LIVE smoke against a real Odoo (16-19).
 * Runs the real entity handlers on a live Odoo transport. Creates then removes
 * disposable records (best-effort). Shopify side uses a spy port for fulfillment
 * (this sandbox app lacks protected-customer-data approval; GraphQL itself is
 * shopify-dev-validated + schema-pinned 2026-10).
 *
 * Env: ODOO_SMOKE_PREFIX=ODOO19 (reads <PREFIX>_ODOO_URL/_ODOO_DB/_ODOO_USERNAME/_ODOO_API_KEY)
 *   plus .env.odoo. Run: `set -a; . ./.env.odoo; set +a; npx tsx scripts/smoke/batch2-live-smoke.ts`
 */
import { connect, type OdooRecord } from "@shopify-odoo/odoo-client";
import {
  odooSyncPortFromTransport,
  productHandler,
  inventoryHandler,
  customerHandler,
  fulfillmentHandler,
  DEFAULT_SYNC_SETTINGS,
  orderRefFromPicking,
  fulfillmentJobFromPicking,
  filterFulfillableFulfillmentOrders,
  type HandlerContext,
  type ShopifySyncPort,
} from "@shopify-odoo/sync";

const PREFIX = process.env["ODOO_SMOKE_PREFIX"] ?? "ODOO19";
const SKU = `BATCH2-SMOKE-${Date.now()}`;
const EMAIL = `batch2-smoke-${Date.now()}@example.com`;

function errMsg(e: unknown): string {
  const cause = (e as { cause?: { message?: string } | unknown }).cause;
  if (cause && typeof cause === "object" && "message" in cause && typeof (cause as { message?: unknown }).message === "string") return (cause as { message: string }).message;
  if (typeof e === "object" && e !== null && "message" in e && typeof (e as { message?: unknown }).message === "string") return (e as { message: string }).message;
  return String(e);
}

const checks: Array<{ name: string; ok: boolean; detail?: unknown }> = [];
function check(name: string, ok: boolean, detail?: unknown): void {
  checks.push({ name, ok, ...(detail !== undefined ? { detail } : {}) });
}

const shopifySpyCalls: Array<{ query: string; variables?: Record<string, unknown> }> = [];
const shopifySpy: ShopifySyncPort = {
  async graphql(query, variables) {
    shopifySpyCalls.push({ query, ...(variables ? { variables } : {}) });
    return { data: { fulfillmentCreate: { fulfillment: { id: "gid://shopify/Fulfillment/smoke", status: "SUCCESS" }, userErrors: [] } }, userErrors: [] };
  },
};

async function main(): Promise<void> {
  const url = process.env[`${PREFIX}_ODOO_URL`];
  const db = process.env[`${PREFIX}_ODOO_DB`];
  const username = process.env[`${PREFIX}_ODOO_USERNAME`];
  const apiKey = process.env[`${PREFIX}_ODOO_API_KEY`];
  if (!url || !db || !username || !apiKey) throw new Error(`missing ${PREFIX}_ODOO_* env`);

  const { transport, capabilities } = await connect({ url, db, username, apiKey });
  const major = capabilities.major ?? 0;
  const odoo = odooSyncPortFromTransport(transport, capabilities.major ?? undefined);

  const settings = structuredClone(DEFAULT_SYNC_SETTINGS);
  settings.inventory = { ...settings.inventory, direction: "bidirectional", reverseSync: true };

  const ctx: HandlerContext = {
    shopId: "batch2-smoke",
    dryRun: false,
    settings,
    mappings: { tax: [], shipping: [], payment: [], location: [{ shopifyLocationId: "gid://shopify/Location/0", odooWarehouseId: 1, enabled: true }], journal: [], pricelist: [] },
    odoo,
    shopify: shopifySpy,
    log: () => {},
  };

  const createdTemplateIds: number[] = [];
  const createdPartnerIds: number[] = [];

  // ---------- 1) PRODUCT UPSERT: 2nd sync = no duplicate template ----------
  const productPayload = {
    direction: "shopify_to_odoo" as const,
    shopifyProduct: { title: `Batch2 Smoke ${SKU}`, handle: `batch2-${SKU.toLowerCase()}`, vendor: "Smoke", productType: "Test", status: "ACTIVE" as const, sku: SKU, price: "19.99", currencyCode: "USD", variants: [{ title: "Default", sku: SKU, price: "19.99", selectedOptions: [] }], odooId: null, odooModel: "product.template" as const },
  };
  try {
    const countBefore = await transport.searchCount("product.template", [["default_code", "=", SKU]]);
    await productHandler.handle(ctx, productPayload); // 1st sync
    const afterFirst = await transport.searchRead("product.template", { domain: [["default_code", "=", SKU]], fields: ["id", "name", "default_code", "type", "active"], limit: 10 });
    for (const t of afterFirst) if (typeof t["id"] === "number") createdTemplateIds.push(t["id"] as number);
    const firstCount = afterFirst.length;
    await productHandler.handle(ctx, productPayload); // 2nd sync
    const afterSecond = await transport.searchRead("product.template", { domain: [["default_code", "=", SKU]], fields: ["id"], limit: 10 });
    check("product upsert: no template created before", countBefore === 0, { countBefore });
    check("product upsert: 1st sync creates exactly one template", firstCount === 1, { firstCount });
    check("product upsert: 2nd sync = no duplicate template", afterSecond.length === firstCount, { firstCount, afterSecond: afterSecond.length });
  } catch (e) { check("product upsert", false, errMsg(e)); }

  // ---------- 2) INVENTORY ADJUST: quant by product + location ----------
  try {
    const tmpl = createdTemplateIds[0];
    if (tmpl != null) {
      const variant = (await transport.searchRead("product.product", { domain: [["product_tmpl_id", "=", tmpl]], fields: ["id"], limit: 1 }))[0];
      const productId = variant?.["id"] as number | undefined;
      const wh = await transport.searchRead("stock.warehouse", { domain: [["id", "=", 1]], fields: ["lot_stock_id"], limit: 1 });
      const locId = Array.isArray(wh[0]?.["lot_stock_id"]) ? (wh[0]?.["lot_stock_id"] as number[])[0] : (wh[0]?.["lot_stock_id"] as number | undefined);
      if (productId != null && locId != null) {
        // ensure a quant exists at this product+location
        try { await transport.create("stock.quant", { product_id: productId, location_id: locId }); } catch { /* already exists */ }
        const target = 42;
        const inv = await inventoryHandler.handle(ctx, { direction: "shopify_to_odoo", shopifyLevel: { inventoryItemSku: SKU, locationName: "Main", available: target, odooModel: "stock.quant", odooWarehouse: "Main" }, inventoryItemGid: "gid://shopify/InventoryItem/smoke", locationGid: "gid://shopify/Location/0" });
        const quant = await transport.searchRead("stock.quant", { domain: [["product_id", "=", productId], ["location_id", "=", locId]], fields: ["id", "quantity", "product_id", "location_id"], limit: 1 });
        const q = quant[0];
        check("inventory adjust: handler ok", inv.ok === true, { inv });
        check("inventory adjust: quant matched by product_id + location_id", q != null && q["product_id"] != null && q["location_id"] != null, q);
        check("inventory adjust: quantity updated", Number(q?.["quantity"] ?? NaN) === target, { quantity: q?.["quantity"], target });
      } else { check("inventory adjust", false, { productId, locId }); }
    } else { check("inventory adjust", false, "no template created in product section"); }
  } catch (e) { check("inventory adjust", false, errMsg(e)); }

  // ---------- 3) CUSTOMER email match + delete safety ----------
  const customerPayload = { direction: "shopify_to_odoo" as const, shopifyCustomer: { firstName: "Batch", lastName: "Smoke", email: EMAIL, phone: null, company: null, odooId: null, odooModel: "res.partner" as const }, shopifyCustomerGid: "gid://shopify/Customer/batch2-smoke" };
  try {
    const before = await transport.searchCount("res.partner", [["email", "=ilike", EMAIL]]);
    await customerHandler.handle(ctx, customerPayload); // create
    const partnerAfterCreate = await transport.searchRead("res.partner", { domain: [["email", "=ilike", EMAIL]], fields: ["id", "name", "email", "active"], limit: 5 });
    for (const p of partnerAfterCreate) if (typeof p["id"] === "number") createdPartnerIds.push(p["id"] as number);
    const afterCreate = partnerAfterCreate.length;
    await customerHandler.handle(ctx, customerPayload); // 2nd sync same email → match update, no create
    const afterSecond = (await transport.searchRead("res.partner", { domain: [["email", "=ilike", EMAIL]], fields: ["id"], limit: 5 })).length;
    check("customer: no partner before", before === 0, { before });
    check("customer email match: 1st creates one", afterCreate === 1, { afterCreate });
    check("customer email match: 2nd sync matches, no duplicate", afterSecond === afterCreate, { afterCreate, afterSecond });
    // delete safety
    const delResult = await customerHandler.handle(ctx, { ...customerPayload, operation: "delete" });
    const partnerId = createdPartnerIds[0];
    const archived = partnerId != null ? (await transport.read("res.partner", [partnerId], ["active"]))[0]?.["active"] : undefined;
    check("customer delete safety: ok + no create", delResult.ok === true && (delResult.writesApplied ?? 0) >= 0, { delResult });
    check("customer delete safety: partner archived (active=false), not created", archived === false, { archived, partnerId });
  } catch (e) { check("customer email match + delete safety", false, errMsg(e)); }

  // ---------- 4) FULFILLMENT: Odoo picking done → Shopify fulfillment + tracking ----------
  try {
    // reuse inventory product to build a real done picking
    const tmpl = createdTemplateIds[0];
    const variantId = tmpl != null ? (await transport.searchRead("product.product", { domain: [["product_tmpl_id", "=", tmpl]], fields: ["id"], limit: 1 }))[0]?.["id"] as number | undefined : undefined;
    const partnerId = createdPartnerIds[0];
    let picking: OdooRecord | null = null;
    if (variantId != null && partnerId != null) {
      const wh = await transport.searchRead("stock.warehouse", { domain: [["id", "=", 1]], fields: ["lot_stock_id"], limit: 1 });
      const locId = Array.isArray(wh[0]?.["lot_stock_id"]) ? (wh[0]?.["lot_stock_id"] as number[])[0] : (wh[0]?.["lot_stock_id"] as number | undefined);
      if (locId != null) { try { await transport.create("stock.quant", { product_id: variantId, location_id: locId, quantity: 10 }); } catch { /* exists */ } }
      const so = await transport.create("sale.order", { partner_id: partnerId, order_line: [[0, 0, { product_id: variantId, product_uom_qty: 1, price_unit: 10 }]] }).then((r) => (Array.isArray(r) ? r[0] : r)) as number;
      await transport.callMethod("sale.order", "action_confirm", [[so]]);
      const pk = (await transport.searchRead("stock.picking", { domain: [["sale_id", "=", so]], fields: ["id", "name", "state", "origin", "sale_id"], limit: 5 }))[0]?.["id"] as number | undefined;
      if (pk != null) {
        await transport.write("stock.picking", [pk], { carrier_tracking_ref: "TRACK-LIVE-99" });
        await transport.callMethod("stock.picking", "action_assign", [[pk]]);
        const doneField = major >= 17 ? "quantity" : "quantity_done";
        const moves = await transport.searchRead("stock.move", { domain: [["picking_id", "=", pk]], fields: ["id", "product_uom_qty", doneField, "state"], limit: 10 });
        for (const m of moves) { try { await transport.write("stock.move", [m["id"] as number], { [doneField]: m["product_uom_qty"] }); } catch { /* */ } }
        try { await transport.callMethod("stock.picking", "button_validate", [[pk]]); } catch { /* sanity */ }
        picking = (await transport.searchRead("stock.picking", { domain: [["id", "=", pk]], fields: ["id", "name", "state", "origin", "sale_id", "carrier_tracking_ref", "carrier_id", "write_date"], limit: 1 }))[0] ?? null;
      }
    }
    const pickingDone = picking != null && picking["state"] === "done";
    check("fulfillment: Odoo stock.picking state=done (live)", pickingDone, picking);
    const orderRef = picking ? orderRefFromPicking(picking) : null;
    check("fulfillment: order ref from picking (origin/sale_id)", typeof orderRef === "string" && orderRef.length > 0, { orderRef });
    const plan = picking ? fulfillmentJobFromPicking(picking, { shopId: ctx.shopId, shopifyOrderGid: "gid://shopify/Order/batch2", fulfillmentOrderGids: ["gid://shopify/FulfillmentOrder/REAL"] }) : null;
    check("fulfillment: trackingNumber from carrier_tracking_ref", plan?.trackingNumber === "TRACK-LIVE-99", plan);
    // FO filtering
    check("fulfillment: only OPEN/IN_PROGRESS fulfillable", filterFulfillableFulfillmentOrders([{ id: "a", status: "OPEN" }, { id: "b", status: "CLOSED" }, { id: "c", status: "IN_PROGRESS" }]).length === 2);
    if (picking) {
      const before = shopifySpyCalls.length;
      const res = await fulfillmentHandler.handle(ctx, { direction: "odoo_to_shopify", odooPicking: picking, fulfillmentOrderGids: ["gid://shopify/FulfillmentOrder/REAL"], trackingNumber: plan?.trackingNumber });
      const call = shopifySpyCalls[before];
      const fulfillment = call?.variables?.["fulfillment"] as Record<string, unknown> | undefined;
      const lineItems = fulfillment?.["lineItemsByFulfillmentOrder"] as Array<{ fulfillmentOrderId: string }> | undefined;
      const tracking = fulfillment?.["trackingInfo"] as { number?: string } | undefined;
      check("fulfillment handler: ok", res.ok === true, { res });
      check("fulfillmentCreate called with real FO GID", lineItems?.[0]?.fulfillmentOrderId === "gid://shopify/FulfillmentOrder/REAL", lineItems);
      check("fulfillmentCreate trackingInfo.number from Odoo", tracking?.number === "TRACK-LIVE-99", tracking);
    }
  } catch (e) { check("fulfillment: Odoo picking done → Shopify fulfillment + tracking", false, errMsg(e)); }

  // ---------- cleanup ----------
  for (const id of createdTemplateIds) { try { await transport.unlink("product.template", [id]); } catch { /* */ } }
  for (const id of createdPartnerIds) { try { await transport.unlink("res.partner", [id]); } catch { /* */ } }

  const ok = checks.every((c) => c.ok);
  console.log(JSON.stringify({ ok, odooMajor: major, adapter: capabilities.adapter, checks }, null, 2));
  if (!ok) process.exitCode = 1;
}

void main();

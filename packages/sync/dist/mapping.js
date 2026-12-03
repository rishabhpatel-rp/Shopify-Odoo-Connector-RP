function s(v, fallback = "") {
    return typeof v === "string" ? v : v == null ? fallback : String(v);
}
function sOrNull(v) {
    return typeof v === "string" ? v : v == null ? null : String(v);
}
function n(v, fallback = 0) {
    return typeof v === "number" ? v : fallback;
}
function num(v, fallback = 0) {
    const x = typeof v === "number" ? v : Number(v);
    return Number.isFinite(x) ? x : fallback;
}
function slugify(t) {
    return t.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
export function odooProductToShopify(tmpl, variants = [], currencyCode = "USD") {
    const name = s(tmpl["name"]);
    const sku = tmpl["default_code"] ? s(tmpl["default_code"]) : null;
    const saleOk = tmpl["sale_ok"] !== false;
    const active = tmpl["active"] !== false;
    const status = !active ? "ARCHIVED" : saleOk ? "ACTIVE" : "DRAFT";
    const price = num(tmpl["list_price"]).toFixed(2);
    const vlist = variants.length > 0 ? variants : [{}];
    return {
        title: name,
        handle: slugify(name || sku || "product"),
        vendor: s(tmpl["x_vendor"], s(tmpl["vendor"], "")),
        productType: s(tmpl["categ_id"] && Array.isArray(tmpl["categ_id"]) ? tmpl["categ_id"][1] : tmpl["type"], ""),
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
export function odooStockToShopifyInventory(quant, locationName = "Main Warehouse") {
    return {
        inventoryItemSku: quant["product_id"] && Array.isArray(quant["product_id"]) ? sOrNull(quant["product_id"][1]) : null,
        locationName,
        available: Math.max(0, n(quant["available_quantity"] ?? quant["quantity"])),
        odooModel: "stock.quant",
        odooWarehouse: locationName,
    };
}
export function odooPartnerToShopifyCustomer(partner) {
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
export function odooOrderToShopifyOrder(order, lines = [], currencyCode = "USD") {
    const partnerName = order["partner_id"] && Array.isArray(order["partner_id"]) ? s(order["partner_id"][1]) : null;
    return {
        name: s(order["name"]),
        email: order["email"] ? s(order["email"]) : null,
        totalPrice: num(order["amount_total"]).toFixed(2),
        currencyCode: order["currency_id"] && Array.isArray(order["currency_id"]) ? s(order["currency_id"][1], currencyCode) : currencyCode,
        lineItems: lines.map((l) => ({
            title: l["product_id"] && Array.isArray(l["product_id"]) ? s(l["product_id"][1]) : s(l["name"]),
            quantity: n(l["product_uom_qty"]),
            price: num(l["price_unit"]).toFixed(2),
            sku: l["product_id"] && Array.isArray(l["product_id"]) ? sOrNull(l["product_id"][1]) : null,
        })),
        customerName: partnerName,
        odooId: typeof order["id"] === "number" ? order["id"] : null,
        odooModel: "sale.order",
        financialStatus: s(order["invoice_status"], "pending"),
        note: order["note"] ? s(order["note"]) : null,
    };
}
//# sourceMappingURL=mapping.js.map
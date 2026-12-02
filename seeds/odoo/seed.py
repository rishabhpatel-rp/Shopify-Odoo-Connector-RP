# Run inside `odoo shell -d <db>`. Idempotent seed (section 5.2).
env = env  # noqa: F821

def has_module(name):
    return bool(env["ir.module.module"].sudo().search([("name", "=", name), ("state", "=", "installed")], limit=1))

# currencies
for code in ["USD", "EUR", "GBP"]:
    cur = env["res.currency"].sudo().search([("name", "=", code)], limit=1)
    if cur:
        cur.write({"active": True})

# attribute: Size
Attribute = env["product.attribute"].sudo()
attr = Attribute.search([("name", "=", "Size")], limit=1) or Attribute.create({"name": "Size"})
AttrValue = env["product.attribute.value"].sudo()
for v in ["S", "M", "L"]:
    if not AttrValue.search([("attribute_id", "=", attr.id), ("name", "=", v)], limit=1):
        AttrValue.create({"attribute_id": attr.id, "name": v})
size_values = AttrValue.search([("attribute_id", "=", attr.id)])

# products with variants + image
PTemplate = env["product.template"].sudo()
PProduct = env["product.product"].sudo()
products = [
    ("Connector T-Shirt", "SHIRT", 19.99, True),
    ("Connector Mug", "MUG", 9.99, False),
    ("Connector Hoodie", "HOODIE", 49.99, True),
    ("Connector Sticker Pack", "STICKER", 4.99, False),
]
# Odoo 16/17: type='product'. Odoo 18+: type='consu' + is_storable=True.
storable_vals = {}
if has_module("stock"):
    if "is_storable" in PTemplate._fields:
        storable_vals = {"type": "consu", "is_storable": True}
    else:
        storable_vals = {"type": "product"}

_TINY_PNG = (
    b"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk"
    b"+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="
).decode()

for name, sku, price, has_variants in products:
    tmpl = PTemplate.search([("name", "=", name)], limit=1)
    if tmpl:
        continue
    vals = {
        "name": name,
        "default_code": sku,
        "list_price": price,
        "sale_ok": True,
        "purchase_ok": True,
        **storable_vals,
    }
    if has_variants:
        vals["attribute_line_ids"] = [(0, 0, {"attribute_id": attr.id, "value_ids": [(6, 0, size_values.ids)]})]
    tmpl = PTemplate.create(vals)
    # 1x1 png image (transparent)
    try:
        tmpl.write({"image_1920": _TINY_PNG})
    except Exception as e:  # noqa
        print("image set skipped for %s: %s" % (name, e))

# warehouses + locations
Warehouse = env["stock.warehouse"].sudo()
for i, wname in enumerate(["Main Warehouse", "Secondary Warehouse", "EU Warehouse"]):
    if not Warehouse.search([("name", "=", wname)], limit=1):
        Warehouse.create({"name": wname, "code": "WH%d" % (i + 1)})

# taxes (country_id NOT NULL on account.tax in Odoo 16+)
Tax = env["account.tax"].sudo()
company = env.company
country = company.country_id
if not country:
    country = env.ref("base.us", raise_if_not_found=False) or env["res.country"].sudo().search([], limit=1)
    if country and not company.country_id:
        company.write({"country_id": country.id})
for tname, amount in [("Sales Tax 5%", 5.0), ("Sales Tax 10%", 10.0), ("VAT 20%", 20.0)]:
    if not Tax.search([("name", "=", tname)], limit=1):
        vals = {"name": tname, "amount": amount, "type_tax_use": "sale", "amount_type": "percent"}
        if country:
            vals["country_id"] = country.id
        Tax.create(vals)

# fiscal positions
Fiscal = env["account.fiscal.position"].sudo()
for fname in ["Domestic", "EU B2B", "Export"]:
    if not Fiscal.search([("name", "=", fname)], limit=1):
        Fiscal.create({"name": fname})

# pricelists
Pricelist = env["product.pricelist"].sudo()
for pname in ["Default", "Wholesale", "Retail"]:
    if not Pricelist.search([("name", "=", pname)], limit=1):
        Pricelist.create({"name": pname})

# carriers
Carrier = env["delivery.carrier"].sudo()
any_product = PProduct.search([], limit=1)
for cname in ["Standard Shipping", "Express Shipping"]:
    if not Carrier.search([("name", "=", cname)], limit=1) and any_product:
        Carrier.create({"name": cname, "product_id": any_product.id, "delivery_type": "fixed", "fixed_price": 5.0})

# lots with expiry (product_expiry)
if has_module("product_expiry"):
    Lot = env["stock.lot"].sudo()
    any_product = PProduct.search([], limit=1)
    if any_product:
        for lot_name in ["LOT-A", "LOT-B"]:
            if not Lot.search([("name", "=", lot_name)], limit=1):
                try:
                    Lot.create({"name": lot_name, "product_id": any_product.id})
                except Exception as e:  # noqa
                    print("lot seed skipped: %s" % e)

# customers
Partner = env["res.partner"].sudo()
for cname, email in [("Acme Corp", "buyer@acme.example"), ("Globex", "purchasing@globex.example"), ("Individual Buyer", "solo@example.com")]:
    if not Partner.search([("name", "=", cname)], limit=1):
        Partner.create({"name": cname, "email": email, "customer_rank": 1})

# sample order + invoice
product = PProduct.search([("default_code", "=", "SHIRT")], limit=1) or PProduct.search([], limit=1)
partner = Partner.search([("name", "=", "Acme Corp")], limit=1)
SaleOrder = env["sale.order"].sudo()
if product and partner and not SaleOrder.search([("client_order_ref", "=", "SEED-ORDER-1")], limit=1):
    order = SaleOrder.create(
        {
            "partner_id": partner.id,
            "client_order_ref": "SEED-ORDER-1",
            "order_line": [(0, 0, {"product_id": product.id, "product_uom_qty": 2, "price_unit": product.list_price or 19.99})],
        }
    )
    try:
        order.action_confirm()
        if hasattr(order, "_create_invoices"):
            order._create_invoices().action_post()
    except Exception as e:  # noqa
        print("seed order confirm/invoice skipped: %s" % e)

env.cr.commit()
print("SEED_OK")

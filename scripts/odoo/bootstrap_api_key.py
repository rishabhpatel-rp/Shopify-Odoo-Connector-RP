# Run inside `odoo shell -d <db>` with --db_host/--db_user/--db_password set.
# Creates API user + API key; prints CONNECTOR_API_USER=... and ODOO_API_KEY=...
#
# Verified Docker odoo:16–19 2026-12-02:
# - 16/17: _generate(scope, name)
# - 18/19: _generate(scope, name, expiration_date)
# - 19 res.users uses group_ids (not groups_id)
# - 19 generate() renews an existing key; do not use for first create

LOGIN = "connector_api"
USER_NAME = "Connector API"

Users = env["res.users"].sudo()  # noqa: F821
fields = Users._fields
group_field = "group_ids" if "group_ids" in fields else "groups_id"

# Grant admin + model-access groups so the connector can create/read/write/delete
# (ir.model.access + `_is_admin` = base.group_erp_manager; contact CRUD =
# base.group_partner_manager). base.group_system alone is NOT sufficient on Odoo 16-19.
# stock/mrp: product.template search_read can compute bom_count / stock fields and
# AccessError without Manufacturing + Inventory groups (verified Odoo 16 2026-12-03).
GROUPS = [
    "base.group_system",
    "base.group_erp_manager",
    "base.group_partner_manager",
    "sales_team.group_sale_manager",
    "account.group_account_manager",
    "stock.group_stock_manager",
    "mrp.group_mrp_manager",
]
group_ids = []
for xml_id in GROUPS:
    try:
        group_ids.append(env.ref(xml_id).id)  # noqa: F821
    except Exception:
        pass

user = Users.search([("login", "=", LOGIN)], limit=1)
if not user:
    user = Users.create({"name": USER_NAME, "login": LOGIN, group_field: [(6, 0, group_ids)]})
else:
    user.write({group_field: [(4, gid) for gid in group_ids]})  # additive, idempotent

# clear ACL caches so freshly granted groups take effect immediately
try:
    env["ir.model.access"].clear_caches()  # noqa: F821
except Exception:
    pass

ApiKeys = env["res.users.apikeys"].sudo().with_user(user)  # noqa: F821
# Prefer _generate — stable across 16–19; pass expiration_date when required.
try:
    key = ApiKeys._generate(None, "shopify-odoo-connector")
except TypeError:
    key = ApiKeys._generate(None, "shopify-odoo-connector", False)

env.cr.commit()  # noqa: F821
print("CONNECTOR_API_USER=%s" % LOGIN)
print("ODOO_API_KEY=%s" % key)

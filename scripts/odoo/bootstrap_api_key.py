# Run inside `odoo shell -d <db>`. Creates an API user + API key; prints KEY=... CONNECTOR_API_USER=...
import secrets

env = env  # noqa: F821  (injected by odoo shell)

LOGIN = "connector_api"
USER_NAME = "Shopify-Odoo Connector API"

Users = env["res.users"].sudo()
user = Users.search([("login", "=", LOGIN)], limit=1)
if not user:
    user = Users.create(
        {
            "name": USER_NAME,
            "login": LOGIN,
            "email": "",
            "groups_id": [(6, 0, [env.ref("base.group_system").id])],
        }
    )

ApiKeys = env["res.users.apikeys"].sudo().with_user(user)
key = secrets.token_urlsafe(30)
try:
    created = ApiKeys.generate(key=key, scope=None, name="shopify-odoo-connector", expiration_date=False)
    key = created or key
except TypeError:
    created = ApiKeys.generate(key, None, "shopify-odoo-connector", False)
    key = created or key

env.cr.commit()
print("CONNECTOR_API_USER=%s" % LOGIN)
print("ODOO_API_KEY=%s" % key)

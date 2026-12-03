# Part of Shopify-Odoo Connector. Independent implementation; no proprietary code.
# Phase 9 (§6.4) optional companion module. Target series note in README; branch per Odoo major.
{
    "name": "Shopify Connector Bridge",
    "version": "18.0.1.0.0",
    "summary": "Signed real-time push of create/write/unlink events to the Shopify-Odoo connector app.",
    "description": """
Shopify Connector Bridge
========================
Optional companion module for the Shopify-Odoo Connector app.

* Adds an indexed ``x_shopify_id`` field on key models (product.template, product.product,
  res.partner, sale.order, account.move, stock.picking).
* Emits **signed** push events (HMAC-SHA256, timestamp + nonce replay protection) to the
  connector app's signed-push endpoint on create/write/unlink.
* Keeps an internal retry queue (``shopify.bridge.queue``); a scheduled action retries with backoff.
* Without this module the connector falls back to ``write_date`` polling; nothing is required to sync.

Configuration (Settings > Technical > Parameters, or this module's settings):
* ``shopify_connector_bridge.app_url`` — connector app base URL (e.g. https://connector.example).
* ``shopify_connector_bridge.shop_id`` — connector shop id for this Odoo company/database.
* ``shopify_connector_bridge.bridge_secret`` — shared HMAC secret (also stored encrypted app-side).
* ``shopify_connector_bridge.enabled`` — master switch for emitting events.
* ``shopify_connector_bridge.company_id`` — restrict emission to one company (multi-company isolation).

**No proprietary code.** HMAC over ``timestamp.nonce.body``; receiver validates + dedupes nonce.
""",
    "author": "Independent implementation (no proprietary copying)",
    "website": "https://example.invalid",
    "category": "Technical",
    "license": "LGPL-3",
    "depends": ["base", "sale_management", "stock", "account"],
    "data": [
        "data/ir_cron.xml",
        "security/ir.model.access.csv",
    ],
    "installable": True,
    "application": False,
    "auto_install": False,
}

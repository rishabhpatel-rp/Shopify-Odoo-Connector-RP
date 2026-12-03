# Part of Shopify-Odoo Connector. Independent implementation; no proprietary code.
"""Optional inbound controller.

The connector app does NOT require any inbound route on Odoo. This controller only exposes a
tiny authenticated health/handshake endpoint for the connector app's "companion module
handshake" (plan C7). Signed push is OUTBOUND from Odoo → app; nothing sensitive is exposed.
"""
import json

from odoo import http
from odoo.http import request


class ShopifyBridgeController(http.Controller):
    @http.route("/shopify_bridge/ping", type="http", auth="user", methods=["GET"], csrf=False)
    def ping(self, **_kw):
        """Authenticated handshake: confirms module installed + version. No secrets returned."""
        params = request.env["ir.config_parameter"].sudo()
        body = {
            "ok": True,
            "module": "shopify_connector_bridge",
            "version": "18.0.1.0.0",
            "shopId": params.get_param("shopify_connector_bridge.shop_id") or None,
            "enabled": (params.get_param("shopify_connector_bridge.enabled") or "1").lower() not in ("0", "false"),
            # NOTE: bridge secret is never returned.
        }
        return request.make_response(json.dumps(body), headers=[("Content-Type", "application/json")])

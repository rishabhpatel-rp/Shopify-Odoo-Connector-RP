# Part of Shopify-Odoo Connector. Independent implementation; no proprietary code.
"""Internal retry queue + shared mixin for signed real-time push (Phase 9, plan §6.4).

Emission is best-effort and NEVER blocks or breaks the underlying create/write/unlink:
any failure just leaves a pending queue row for the scheduled retry. The connector app
independently re-reads source-of-truth from Odoo; push is a latency optimization, and the
app falls back to ``write_date`` polling when this module is absent.
"""
import hashlib
import hmac
import json
import logging
import secrets
import time

from odoo import api, fields, models

_logger = logging.getLogger(__name__)

PUSH_TIMEOUT_SECONDS = 10
MAX_RETRIES = 8
BACKOFF_BASE_SECONDS = 5


def _now_iso():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


class ShopifyBridgeQueue(models.Model):
    """Internal retry queue for outbound signed events."""

    _name = "shopify.bridge.queue"
    _description = "Shopify Bridge Push Queue"
    _order = "create_date desc"

    model = fields.Char(required=True, index=True)
    odoo_id = fields.Integer(required=True, index=True)
    action = fields.Selection(
        [("create", "create"), ("write", "write"), ("unlink", "unlink")],
        required=True,
    )
    x_shopify_id = fields.Char(index=True)
    company_id = fields.Many2one("res.company", string="Company", index=True)
    changed_fields = fields.Char(help="Comma-separated field names that changed (write).")
    payload = fields.Text(help="Optional JSON snapshot; app re-reads source of truth.")
    state = fields.Selection(
        [("pending", "pending"), ("done", "done"), ("failed", "failed")],
        default="pending",
        index=True,
    )
    attempts = fields.Integer(default=0)
    last_error = fields.Text()
    next_attempt = fields.Datetime(default=fields.Datetime.now)

    # ---- configuration ----
    @api.model
    def _bridge_params(self):
        params = self.env["ir.config_parameter"].sudo()
        return {
            "app_url": (params.get_param("shopify_connector_bridge.app_url") or "").rstrip("/"),
            "shop_id": params.get_param("shopify_connector_bridge.shop_id") or "",
            "secret": params.get_param("shopify_connector_bridge.bridge_secret") or "",
            "enabled": (params.get_param("shopify_connector_bridge.enabled") or "1").lower() not in ("0", "false"),
            "only_company": params.get_param("shopify_connector_bridge.company_id") or "",
        }

    @api.model
    def _bridge_enabled(self):
        p = self._bridge_params()
        if not p["enabled"]:
            return False
        if p["only_company"] and self.env.company.id != int(p["only_company"]):
            return False
        return bool(p["app_url"].strip() and p["shop_id"].strip() and p["secret"].strip())

    # ---- emission API ----
    @api.model
    def enqueue_event(self, model, odoo_id, action, x_shopify_id=None, changed_fields=None, company_id=None, payload=None):
        """Create a pending queue row and try to flush immediately (best-effort)."""
        if not self._bridge_enabled():
            return self.browse()
        rec = self.create(
            {
                "model": model,
                "odoo_id": int(odoo_id),
                "action": action,
                "x_shopify_id": x_shopify_id or False,
                "changed_fields": ",".join(changed_fields or []) or False,
                "company_id": company_id or self.env.company.id,
                "payload": json.dumps(payload) if payload is not None else False,
                "state": "pending",
            }
        )
        try:
            rec._flush_one()
        except Exception as exc:  # noqa: BLE001 - never break caller
            _logger.warning("shopify bridge immediate flush failed (will retry): %s", exc)
        return rec

    def _flush_one(self):
        self.ensure_one()
        p = self._bridge_params()
        if not (p["app_url"] and p["shop_id"] and p["secret"]):
            raise ValueError("shopify_connector_bridge not fully configured")
        endpoint = p["app_url"] + "/webhooks/bridge"

        body = json.dumps(
            {
                "shopId": p["shop_id"],
                "model": self.model,
                "odooId": self.odoo_id,
                "action": self.action,
                "xShopifyId": self.x_shopify_id or None,
                "companyId": self.company_id.id if self.company_id else None,
                "changedFields": (self.changed_fields or "").split(",") if self.changed_fields else [],
                "occurredAt": _now_iso(),
                "payload": json.loads(self.payload) if self.payload else None,
            },
            separators=(",", ":"),
        ).encode("utf-8")

        timestamp = str(int(time.time()))
        nonce = secrets.token_hex(16)
        signing_string = timestamp.encode() + b"." + nonce.encode() + b"." + body
        signature = hmac.new(p["secret"].encode("utf-8"), signing_string, hashlib.sha256).hexdigest()

        import urllib.request  # noqa: PLC0415 - stdlib; no hard dependency on `requests`

        req = urllib.request.Request(
            endpoint,
            data=body,
            method="POST",
            headers={
                "Content-Type": "application/json",
                "X-Shopify-Bridge-Shop": p["shop_id"],
                "X-Shopify-Bridge-Timestamp": timestamp,
                "X-Shopify-Bridge-Nonce": nonce,
                "X-Shopify-Bridge-Signature": "v1=" + signature,
                "User-Agent": "shopify-connector-bridge/1.0",
            },
        )
        with urllib.request.urlopen(req, timeout=PUSH_TIMEOUT_SECONDS) as resp:  # noqa: S310 - app_url operator-configured
            if resp.status >= 300:
                raise ValueError("app returned HTTP %s" % resp.status)

        self.write({"state": "done", "last_error": False, "attempts": self.attempts + 1})

    @api.model
    def _cron_retry_pending(self):
        """Scheduled action: retry pending/failed with exponential backoff. Never raises."""
        if not self._bridge_enabled():
            return
        now = fields.Datetime.now()
        domain = [("state", "in", ("pending", "failed")), ("attempts", "<", MAX_RETRIES), ("next_attempt", "<=", now)]
        for rec in self.search(domain, limit=200):
            try:
                rec._flush_one()
            except Exception as exc:  # noqa: BLE001
                attempts = rec.attempts + 1
                backoff = BACKOFF_BASE_SECONDS * (2 ** min(attempts, 10))
                rec.write(
                    {
                        "state": "failed",
                        "attempts": attempts,
                        "last_error": str(exc)[:1000],
                        "next_attempt": fields.Datetime.add(now, seconds=backoff),
                    }
                )
                _logger.warning("shopify bridge retry failed for %s: %s", rec.id, exc)


class ShopifyBridgeMixin(models.AbstractModel):
    """Mixin: indexed x_shopify_id + `_emit_bridge_event`."""

    _name = "shopify.bridge.mixin"
    _description = "Shopify Bridge Mixin"

    x_shopify_id = fields.Char(string="Shopify ID", index=True, help="Connector-owned Shopify GID link.")

    def _emit_bridge_event(self, action, changed_fields=None, model_name=None):
        """Best-effort emit; never raises."""
        try:
            q = self.env["shopify.bridge.queue"]
            name = model_name or self._name
            for rec in self:
                q.enqueue_event(
                    name,
                    rec.id,
                    action,
                    x_shopify_id=rec.x_shopify_id or None,
                    changed_fields=changed_fields,
                    company_id=rec.company_id.id if "company_id" in rec and rec.company_id else None,
                )
        except Exception as exc:  # noqa: BLE001
            _logger.warning("shopify bridge %s emit failed: %s", action, exc)

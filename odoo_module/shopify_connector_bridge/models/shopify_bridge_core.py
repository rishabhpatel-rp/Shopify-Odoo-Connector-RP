# Part of Shopify-Odoo Connector. Independent implementation; no proprietary code.
"""Attach `shopify.bridge.mixin` (indexed x_shopify_id) to key models + emit signed events.

Explicit `_inherit` (Odoo-safe; no monkey-patching). `_name` equals the inherited model to
*extend* it rather than create a new table. Emission is best-effort via `_emit_bridge_event`.
"""
from odoo import api, models

BRIDGE_MODEL = "_bridge_model"


class ProductTemplateBridge(models.Model):
    _inherit = ["product.template", "shopify.bridge.mixin"]
    _name = "product.template"

    @api.model_create_multi
    def create(self, vals_list):
        records = super(ProductTemplateBridge, self).create(vals_list)
        self._emit_bridge_event("create", model_name="product.template")
        return records

    def write(self, vals):
        res = super(ProductTemplateBridge, self).write(vals)
        self._emit_bridge_event("write", changed_fields=sorted(vals.keys()), model_name="product.template")
        return res

    def unlink(self):
        self._emit_bridge_event("unlink", model_name="product.template")
        return super(ProductTemplateBridge, self).unlink()


class ProductProductBridge(models.Model):
    _inherit = ["product.product", "shopify.bridge.mixin"]
    _name = "product.product"

    @api.model_create_multi
    def create(self, vals_list):
        records = super(ProductProductBridge, self).create(vals_list)
        self._emit_bridge_event("create", model_name="product.product")
        return records

    def write(self, vals):
        res = super(ProductProductBridge, self).write(vals)
        self._emit_bridge_event("write", changed_fields=sorted(vals.keys()), model_name="product.product")
        return res

    def unlink(self):
        self._emit_bridge_event("unlink", model_name="product.product")
        return super(ProductProductBridge, self).unlink()


class ResPartnerBridge(models.Model):
    _inherit = ["res.partner", "shopify.bridge.mixin"]
    _name = "res.partner"

    @api.model_create_multi
    def create(self, vals_list):
        records = super(ResPartnerBridge, self).create(vals_list)
        self._emit_bridge_event("create", model_name="res.partner")
        return records

    def write(self, vals):
        res = super(ResPartnerBridge, self).write(vals)
        self._emit_bridge_event("write", changed_fields=sorted(vals.keys()), model_name="res.partner")
        return res

    def unlink(self):
        self._emit_bridge_event("unlink", model_name="res.partner")
        return super(ResPartnerBridge, self).unlink()


class SaleOrderBridge(models.Model):
    _inherit = ["sale.order", "shopify.bridge.mixin"]
    _name = "sale.order"

    @api.model_create_multi
    def create(self, vals_list):
        records = super(SaleOrderBridge, self).create(vals_list)
        self._emit_bridge_event("create", model_name="sale.order")
        return records

    def write(self, vals):
        res = super(SaleOrderBridge, self).write(vals)
        self._emit_bridge_event("write", changed_fields=sorted(vals.keys()), model_name="sale.order")
        return res

    def unlink(self):
        self._emit_bridge_event("unlink", model_name="sale.order")
        return super(SaleOrderBridge, self).unlink()


class AccountMoveBridge(models.Model):
    _inherit = ["account.move", "shopify.bridge.mixin"]
    _name = "account.move"

    @api.model_create_multi
    def create(self, vals_list):
        records = super(AccountMoveBridge, self).create(vals_list)
        self._emit_bridge_event("create", model_name="account.move")
        return records

    def write(self, vals):
        res = super(AccountMoveBridge, self).write(vals)
        self._emit_bridge_event("write", changed_fields=sorted(vals.keys()), model_name="account.move")
        return res

    def unlink(self):
        self._emit_bridge_event("unlink", model_name="account.move")
        return super(AccountMoveBridge, self).unlink()


class StockPickingBridge(models.Model):
    _inherit = ["stock.picking", "shopify.bridge.mixin"]
    _name = "stock.picking"

    @api.model_create_multi
    def create(self, vals_list):
        records = super(StockPickingBridge, self).create(vals_list)
        self._emit_bridge_event("create", model_name="stock.picking")
        return records

    def write(self, vals):
        res = super(StockPickingBridge, self).write(vals)
        self._emit_bridge_event("write", changed_fields=sorted(vals.keys()), model_name="stock.picking")
        return res

    def unlink(self):
        self._emit_bridge_event("unlink", model_name="stock.picking")
        return super(StockPickingBridge, self).unlink()

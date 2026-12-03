# Shopify Connector Bridge (optional companion Odoo module)

Independent implementation for the **Shopify-Odoo Connector** app. **No proprietary code, branding, or assets.**

Phase 9 (plan §6.4) optional companion module. It emits **signed** real-time push events to the connector app's
**signed-push endpoint**; without it, the connector falls back to `write_date` polling (no module required to sync).

## Series / branches

Odoo changes `ir.cron` fields between series (e.g. Odoo 17 `numbercall`, removed Odoo 18; `_commit_progress` Odoo 19).
This scaffold targets **Odoo 18/19** conventions; **branch per Odoo major version** for 16/17 (plan §6.4). Versioned
`_inherit` targets are stable across 16–19; adjust `__manifest__.py` `version` prefix (`16.0.`, `17.0.`, `18.0.`, `19.0.`).

## What it adds

- `x_shopify_id` (indexed) on `product.template`, `product.product`, `res.partner`, `sale.order`, `account.move`, `stock.picking`
  via `shopify.bridge.mixin`.
- `shopify.bridge.queue` internal retry queue + scheduled `_cron_retry_pending` (exponential backoff, never breaks caller).
- Signed push on `create` / `write` / `unlink`.
- `GET /shopify_bridge/ping` authenticated handshake (no secrets returned).

## Signed push (wire contract — verified app-side)

POST `${app_url}/webhooks/bridge`, JSON body, headers:

```
X-Shopify-Bridge-Shop: <shop_id>
X-Shopify-Bridge-Timestamp: <unix seconds>
X-Shopify-Bridge-Nonce: <random hex>
X-Shopify-Bridge-Signature: v1=<hex HMAC-SHA256>
```

Signature = `HMAC_SHA256(secret, timestamp + "." + nonce + "." + raw_body)` (hex). Receiver:
constant-time compare; reject stale timestamp (±5 min); reject replayed nonce; only then act.
Body: `{ shopId, model, odooId, action(create|write|unlink), xShopifyId, companyId, changedFields[], occurredAt, payload }`.
App re-reads source-of-truth from Odoo; push is a latency hint, not a trusted payload.

## Configuration (`ir.config_parameter`)

- `shopify_connector_bridge.app_url`
- `shopify_connector_bridge.shop_id`
- `shopify_connector_bridge.bridge_secret` (shared HMAC secret; stored encrypted app-side as `OdooConnection.bridgeSecretEnc`)
- `shopify_connector_bridge.enabled` (`1`/`0`, default `1`)
- `shopify_connector_bridge.company_id` (optional; restrict emission to one company — multi-company isolation)

## Install

```
# place under Odoo addons path
odoo-bin -d <db> -i shopify_connector_bridge
```

Set the parameters above, then run `make verify` on the connector app. **Code-only scaffold; not run against live Odoo here.**

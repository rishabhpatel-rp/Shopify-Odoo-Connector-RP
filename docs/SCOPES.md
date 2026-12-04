# Shopify access scopes — minimal & review-safe (user requirements 1 & 3)

**App is TOTALLY FREE. No payment details required. No billing scope. No app-charge scope.** (Overrides section 15/B1; see `docs/DECISIONS.md`.)  
**Public app** → **no scope rejection from Shopify review** → request **only scopes the app actually uses**, **no unused/wildcard scopes**, add **incrementally per shipped feature**, never request protected data without approval. Section 0/14 + verified `docs/VERIFIED_FACTS.md`. Scope names verified 2026-11-30 `https://shopify.dev/docs/api/usage/access-scopes`.

## Principle
- Minimal initial scope set; grow as features ship; **every scope maps to a concrete feature** (table). 
- **No `read_all_orders` initially** (needs approval; only for >60-day orders; add when historical import order range requires). 
- **No protected-customer-data scopes without H3 approval**; customer sync uses base `read_customers`/`write_customers`. 
- **No Shopify Payments/payouts scopes** in base set; `read_shopify_payments_payouts` + `read_shopify_payments_accounts` (or `read_shopify_payments`; payouts query needs `read_shopify_payments`/`read_shopify_payments_accounts` per shopify-dev validate 2026-10) added **only if payout→journal ships** + protected-data approval. Batch 3 ships payout→journal but scope remains un-added pending owner approval. 
- **No billing scopes** (app free; no `appSubscription*` usage). 
- No `read_users`, `read_reports`, `read_themes`, `read_content`, etc. 

## Minimal base scope set (Phase-1 submission; core sync)
| Scope | Why | Feature |
|---|---|---|
| `read_products` | read products/variants/images/collections/metafields on products | product sync Odoo↔Shopify; collections read |
| `write_products` | create/update products/variants/images/collections | product sync; collection sync; `collectionCreate/Update`; `productCreate/Update`; `stagedUploads`+`fileCreate` for images |
| `read_inventory` | read inventory levels/items | inventory sync |
| `write_inventory` | `inventorySetQuantities`/adjust/activate | inventory sync Odoo→Shopify + reverse |
| `read_locations` | map Shopify locations↔Odoo warehouses | location mapping; inventory; fulfillment routing |
| `read_orders` | read orders (≤60d) + refunds | order→Odoo; fulfillment; refunds |
| `write_orders` | order updates/tags/notes/writeback; orderCreate for Odoo→Shopify status | O14 writeback; cancellation handling (+ reverse where enabled) |
| `read_customers` | customer/contact/address sync | U1–U5 |
| `write_customers` | create/update customers | U2 two-way; matching |
| `read_fulfillments` | read fulfillments/tracking | F1–F5; reverse |
| `write_fulfillments` | `fulfillmentCreate`, `fulfillmentTrackingInfoUpdate`, fulfillment order actions | F1 Odoo→Shopify fulfillment; F5 notify |

## Fulfillment-order scopes (add for F4; choose per fulfillment model; NOT requesting all blindly)
- `read_merchant_managed_fulfillment_orders` / `write_merchant_managed_fulfillment_orders`
- `read_assigned_fulfillment_orders` / `write_assigned_fulfillment_orders`
- `read_third_party_fulfillment_orders` / `write_third_party_fulfillment_orders`
- (`read_marketplace_fulfillment_orders`, `read_marketplace_orders`, `read_buyer_membership_orders` only if those order types shipped)

## Optional, added only when feature shipped + verified (NOT in base)
- Historical orders >60d: `read_all_orders` (approval). **Wave E6 historical import**: orders ≤60d `read_orders`; `read_all_orders` only >60d AND after Shopify approval; NOT in base. 
- Returns: `read_returns`/`write_returns`. Draft orders: `read_draft_orders`/`write_draft_orders`. Order edits `read_order_edits`/`write_order_edits`. 
- Metafields/metaobjects (§7; **Wave E4 shipped**): `read_metaobjects`,`write_metaobjects`,`read_metaobject_definitions`,`write_metaobject_definitions`. App-owned `$app` metafields/metaobjects auto-installed via `shopify.app.toml`. 
- Locales/translations: `read_locales`,`write_locales`,`read_translations`,`write_translations`. 
- Markets/publications/payment terms/listings: `read_markets`,`read_publications`,`write_publications`,`read_payment_terms`,`read_product_listings`,`read_channels`. 
- B2B: `read_companies` only (**Wave E5**; Shopify→Odoo partner upsert; requires Shopify Plus + B2B; `requiresPlus` gate). **`write_companies` removed 2026-12-03** — app does not call `companyCreate` / Shopify company writes. 
- Protected customer data (H3 approval): `read_customers`/`write_customers` sensitive fields; **protected-data request**. 
- Payouts→journal (protected data approval; **Batch 3 / Wave C3 shipping**): `read_shopify_payments_payouts`,`read_shopify_payments_accounts`(or `read_shopify_payments`). **shopify-dev `validate` 2026-10 says the payouts query itself requires `read_shopify_payments` or `read_shopify_payments_accounts`.** **CURRENTLY MISSING in `app/shopify.app.toml`** — payout poller logs scope note + skips until owner grants scope + protected-data approval (`docs/BLOCKERS.md` BLOCKED-HUMAN). Dry-run balanced journal still requires read scope. NOT added to base TOML without approval. 
- CRM abandoned checkouts: `read_checkouts`. 

## Mandatory app-level (no scope; required for public app review, §11/Phase 11)
- `app/uninstalled`; mandatory compliance webhooks `customers/data_request`, `customers/redact`, `shop/redact` (`compliance_topics`); `app_subscriptions/update` only if billing (not used); HMAC; session-token auth; complete uninstall cleanup. 

## NOT requested (avoid rejection)
No `write_all`, no wildcard; no `read_users`,`read_reports`,`read_themes`,`read_content`,`read_discounts`,`read_gift_cards`,`read_store_credit_*`,`read_shopify_payments_*` in base, no `read_customer_events`, no unused `read_checkouts`, **no `read_collections`/`write_collections` (don't exist)**, **no billing/payment scopes**. 

## Final list (concise, review-safe base)
`read_products write_products read_inventory write_inventory read_locations read_orders write_orders read_customers write_customers read_fulfillments write_fulfillments read_merchant_managed_fulfillment_orders write_merchant_managed_fulfillment_orders` (+ optionals when those features shipped; + `read_all_orders`/protected-data/payouts only with approval; + `read_metaobjects,write_metaobjects` (E4); + `read_companies` (E5; no `write_companies` until Shopify company writes ship). 

**Batch 2 / Wave C2 (shipped):** `read_merchant_managed_fulfillment_orders` + `write_merchant_managed_fulfillment_orders` added to `app/shopify.app.toml` for `order.fulfillmentOrders` reads + `fulfillmentCreate` on merchant-managed fulfillment orders (`assigned`/`third_party` NOT requested). Required scopes confirmed by `shopify-dev_validate` 2026-12-03 (also accepts `read_orders`); `read_fulfillments`/`write_fulfillments` retained. 
```json
{ "access_scopes": { "scopes": "read_products,write_products,read_inventory,write_inventory,read_locations,read_orders,write_orders,read_customers,write_customers,read_fulfillments,write_fulfillments,read_merchant_managed_fulfillment_orders,write_merchant_managed_fulfillment_orders" } }
```

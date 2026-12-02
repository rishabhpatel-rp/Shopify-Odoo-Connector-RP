# Verified external API facts

Every external API detail used in this codebase is verified here against **current official documentation** (rule 0.1).  
**Verification date for all entries below: 2026-11-30** (system date). Re-verify before relying in production; Shopify ships quarterly.

Sources used only for verification; **no proprietary code/text/branding/assets are copied** (rule 0.6).

---

## Shopify — GraphQL Admin API (only; REST Admin is legacy and not used)

### Versioning
- **API version is pinned in ONE constant:** `SHOPIFY_API_VERSION = "2026-10"` (`packages/shopify-client/src/api-version.ts`). Shopify **GraphQL Admin API only** (rule 0.2).
- Latest **stable** version = **`2026-10`**; released quarterly (1st day of quarter, 17:00 UTC); each stable supported **≥12 months**; ≥9 months overlap; `unstable` for dev only; `2027-01` release candidate. `2025-10` becomes **unsupported 2026-11-16 15:00 UTC** (today 2026-11-30 → already unsupported).
- Request version in URL; response header `X-Shopify-API-Version` reflects version actually used; **falls forward** to oldest accessible stable if target inaccessible; always send an explicit version.
- Source: https://shopify.dev/docs/api/usage/versioning (retrieved 2026-11-30). Bundled `supported-versions-schema.json` in Shopify AI Toolkit lists `2026-07` `latestVersion`; live page + Shopify MCP say `2026-10` latest stable; live page wins. Cross-check: https://shopify.dev/docs/api/admin-graphql/2026-10 .

### Endpoint
- `POST https://{shop}.myshopify.com/admin/api/{version}/graphql.json`. GraphQL only; one version constant.
- Source: https://shopify.dev/docs/api/usage/versioning + Admin GraphQL reference (2026-10).

### Access scopes (names verified on https://shopify.dev/docs/api/usage/access-scopes, 2026-11-30)
Minimal incremental per feature (rule "add scopes incrementally"). **Request only what enabled features need** (section 14). Base + expand:
- Products/variants/images: `read_products`, `write_products`
- Collections: **no separate collection scope** — `Collection` requires `read_products`, create/update `collectionCreate/Update` need `write_products` (verified); `read_collections`/`write_collections` do NOT exist; publications: `read_publications`, `write_publications`, `read_product_listings`, `read_channels`
- Inventory: `read_inventory`, `write_inventory`, `read_locations`, `read_product_inventory`; inventory shipments/transfers have separate `read_inventory_shipments`/`write_inventory_shipments`, `read_inventory_transfers`/`write_inventory_transfers`
- Orders: `read_orders`, `write_orders` (covers orders ≤60 days); **`read_all_orders`** for older (needs Shopify approval); `read_order_edits`/`write_order_edits`; `read_draft_orders`/`write_draft_orders`; returns `read_returns`/`write_returns`; `read_marketplace_orders`, `read_buyer_membership_orders` (per-webhook variants seen on `refunds/create`)
- Fulfillment orders: `read_merchant_managed_fulfillment_orders`/`write_merchant_managed_fulfillment_orders`; `read_assigned_fulfillment_orders`/`write_assigned_fulfillment_orders`; `read_third_party_fulfillment_orders`/`write_third_party_fulfillment_orders`; `read_fulfillments`/`write_fulfillments`; `read_marketplace_fulfillment_orders`; `read_assigned_shipping`/`read_shipping`
- Customers (protected customer data — separate Shopify approval, H3): `read_customers`, `write_customers`; `read_customer_merge`/`write_customer_merge`; `read_customer_tags`; `read_customer_events`; `read_companies` + `write_companies` (B2B)
- **Shopify Payments:** `read_shopify_payments` **or** `read_shopify_payments_accounts`; `read_shopify_payments_accounts_sensitive`; `read_shopify_payments_payouts`; `read_shopify_payments_bank_accounts`; `read_shopify_payments_disputes` (+`write_shopify_payments_dispute_*`); `read_shopify_payments_legal_entities`. (Section 1.1 "Shopify Payments accounts and payouts (read)".)
- Metafields/metaobjects: `read_metaobjects`, `write_metaobjects`, `read_metaobject_definitions`, `write_metaobject_definitions`, market metafields `read_market_metafields`
- Locales/translations: `read_locales`, `write_locales`, `read_translations`, `write_translations`
- Markets: `read_markets`, `write_markets`; payment terms `read_payment_terms`, `write_payment_terms`; locations `read_locations`,`write_locations`; checkouts `read_checkouts`/`write_checkouts`
- App: `app/uninstalled`, `app/subscriptions/update` (`APP_SUBSCRIPTIONS_UPDATE`), `app/scopes_update` (`APP_SCOPES_UPDATE`) need no extra scope. **TOML `topics` must use slash form** (`app/scopes_update`), not underscore (`app_scopes_update`) — CLI rejects the latter (verified live `shopify app dev` 2026-12-02; docs: https://shopify.dev/docs/api/admin-graphql/2026-10/enums/WebhookSubscriptionTopic ; https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration). Relative webhook `uri` + `[build] automatically_update_urls_on_dev = true` — absolute `https://localhost:3000/...` webhook URIs are rejected during app preview.
- Reference also lists (not needed now): `read_gift_cards`, `read_store_credit_*`, `read_discounts`, `read_financial_kyc_information`, etc.

### Webhooks
- **Verify:** header `X-Shopify-Hmac-Sha256` = base64 **HMAC-SHA256 of the raw request body** keyed with app **client secret**; **constant-time compare**; invalid HMAC → **401** (compliance webhooks explicitly; general webhooks must reject); verify **before** processing; read raw body.
- Headers: `X-Shopify-Topic`, `X-Shopify-Shop-Domain`, `X-Shopify-API-Version`, `X-Shopify-Triggered-At` (RFC3339 ns), **`X-Shopify-Webhook-Id`** (unique composite key per **delivery** → **dedupe**; retried deliveries share it; alias `Webhook-Id`), `X-Shopify-Event-Id` (shared across all deliveries of same merchant action), `Webhook-Timestamp`, `Shopify-Hmac-Sha256`.
- **Respond 200 quickly; process async; at-least-once delivery.** Retries: redelivery on non-2xx.
- Subscribe via `webhookSubscriptionCreate` (GraphQL) or app config `shopify.app.toml`. `webhookSubscription` `topic` = **`WebhookSubscriptionTopic`** enum.
- Source: https://shopify.dev/docs/api/admin-graphql/2026-10/enums/WebhookSubscriptionTopic ; https://shopify.dev/docs/apps/build/webhooks ; verifying deliveries.

### Webhook topics (WebhookSubscriptionTopic, verified 2026-11-30)
Products: `PRODUCTS_CREATE` `PRODUCTS_UPDATE` `PRODUCTS_DELETE` `PRODUCT_LISTINGS_*` `PRODUCT_PUBLICATIONS_*` `PRODUCT_FEEDS_*` `VARIANTS_IN_STOCK` `VARIANTS_OUT_OF_STOCK` · Inventory: `INVENTORY_ITEMS_CREATE/UPDATE/DELETE` `INVENTORY_LEVELS_UPDATE/CONNECT/DISCONNECT` `INVENTORY_SHIPMENTS_*` `INVENTORY_TRANSFERS_*` · Orders: `ORDERS_CREATE` `ORDERS_UPDATED` `ORDERS_PAID` `ORDERS_CANCELLED` `ORDERS_FULFILLED` `ORDERS_PARTIALLY_FULFILLED` `ORDERS_EDITED` `ORDERS_DELETE` `ORDERS_LINK_REQUESTED` `ORDER_TRANSACTIONS_CREATE` `ORDERS_RISK_*` · Refunds/returns: `REFUNDS_CREATE` `RETURNS_*` `REVERSE_DELIVERIES_*` `REVERSE_FULFILLMENT_ORDERS_*` · Fulfillment: `FULFILLMENTS_CREATE/UPDATE` `FULFILLMENT_EVENTS_*` `FULFILLMENT_ORDERS_*` (incl. `FULFILLMENT_ORDERS_CANCELLED`, `FULFILLMENT_ORDERS_MOVED`, `FULFILLMENT_ORDERS_SPLIT`, `FULFILLMENT_ORDERS_FULFILLMENT_REQUEST_*`, `FULFILLMENT_ORDERS_CANCELLATION_REQUEST_*`, `FULFILLMENT_ORDERS_ORDER_ROUTING_COMPLETE`, third-party/merchant/assigned variants) · Draft/POS · `DRAFT_ORDERS_*` · Customers: `CUSTOMERS_CREATE/UPDATE/DELETE/DISABLE/ENABLE/MERGE` `CUSTOMER_*` `CUSTOMER_GROUPS_*` · Collections: `COLLECTIONS_*` `COLLECTION_*` · Locations: `LOCATIONS_*` · Checkouts: `CHECKOUTS_CREATE/UPDATE/DELETE` · `CARTS_*` · Companies/B2B `COMPANIES_*` `COMPANY_*` · Metafields `METAFIELD_DEFINITIONS_*` `METAOBJECTS_*` · Markets `MARKETS_*` · `SHOP_UPDATE` · **`APP_UNINSTALLED`** · **`APP_SUBSCRIPTIONS_UPDATE`** `APP_PURCHASES_ONE_TIME_UPDATE` `APP_SCOPES_UPDATE` · `BULK_OPERATIONS_FINISH`.
- **NOT in the enum:** payouts (no payout webhook → **poll** Shopify Payments; see section 9 "payouts (if available, otherwise poll)") and **privacy/compliance topics are NOT GraphQL enum values**; mandatory compliance webhooks are **app-config** (`compliance_topics`, or REST-style paths) separate from `webhookSubscriptionCreate`.

### Mandatory privacy/compliance webhooks (Phase 11; verified)
`customers/data_request`, `customers/redact`, `shop/redact`. Must respond **200**; complete within **30 days** (or don't complete if legally retaining); `shop/redact` arrives **48h after uninstall**; `customers/redact` 5 days after request. Configured `compliance_topics`. `app/uninstalled` separate. Invalid HMAC → 401.
Source: https://shopify.dev/docs/apps/build/compliance/privacy-law-compliance.

### Mutation families (names; will `shopify-dev_validate`-check before use; Phase 4+)
- Products: `productCreate`, `productUpdate`, `productDelete`, `productVariantsBulkCreate`, `productVariantsBulkUpdate`, `productVariantsBulkDelete`, `productCreateMedia`/`productUpdateMedia`, `productDeleteMedia`, `productReorderMedia`, `stagedUploadsCreate`, `fileCreate`, `productPublish`, `productUnpublish`, `productDuplicate`, `productSet`, `collectionCreate/Update/Delete/AddProducts/RemoveProducts`, `collectionReorderProducts`. **Option/variant limits VERIFY before Phase 4** (Shopify historically 3 options/product, 100 values/option, 100 variants/product; Plus higher; `@deferred`...). Section 10.1 says "VERIFY mutation family and option/variant limits; apply merchant policy on overflow". Recording trigger, not asserting numbers.
- Inventory: `inventorySetQuantities`, `inventoryAdjustQuantities`, `inventorySetOnHandQuantities`, `inventoryAdjustQuantity`, `inventoryMoveQuantities`, `inventoryActivate`, `inventoryDeactivate`, `inventoryItemUpdate`, `inventoryBulkToggleActivation`, `inventoryTransferCreate`, `inventoryShipmentCreate`, compare-guard fields (VERIFY exact name at Phase 5; section 10.4 "idempotency/compare guards"). 
- Orders: `orderCreate`, `orderUpdate`, `orderCancel`, `orderMarkAsPaid`, `orderCapture`, `orderClose`, `orderOpen`, `orderEditBegin/...`, `orderInvoiceSend`, `orderRiskAssess`, `draftOrderCreate/Update/Complete/InvoiceSend`, `orderTransactionCreate`. 
- Fulfillment: query `fulfillmentOrders`, `fulfillmentCreate`, `fulfillmentCreateV2`, `fulfillmentCancel`, `fulfillmentTrackingInfoUpdate`, `fulfillmentTrackingInfoUpdateV2`, `fulfillmentEventCreate`, `fulfillmentOrderHold/ReleaseHold`, `fulfillmentOrderAcceptCancellationRequest`, `fulfillmentOrderRejectCancellationRequest`, `fulfillmentOrderSubmitCancellationRequest`, `fulfillmentOrderAssignedLocationUpdate`, `fulfillmentOrderMove`, `fulfillmentOrderSplit`, `fulfillmentOrderReleaseHold`, `fulfillmentOrderAcceptFulfillmentRequest`, `fulfillmentOrderRejectFulfillmentRequest`, `fulfillmentOrderSubmitFulfillmentRequest`. **VERIFY exact names + `assigned`/`merchant-managed`/`third-party` handling at Phase 5.**
- Returns/refunds: `returnCreate`, `returnRequest`, `returnApprove`, `returnClose`, `returnDecline`, `returnProcess`, `returnCancel`, `refundCreate`, `refundLineItem`... VERIFY Phase 6.
- Customers: `customerCreate/Update/Delete`, `customerAddTaxExemptions/RemoveTaxExemptions`, `customerSet`, `customerMerge`, `customerSendAccountInvite`, `customerGenerateAccountActivationUrl`. 
- Metafields: `metafieldsSet`, `metafieldDelete`, `metafieldDefinitionCreate`, `metaobjectCreate/Update/Upsert`. 
- Billing (Phase 10): `appSubscriptionCreate`, `appSubscriptionCancel`, `appSubscriptionTrialExtend`, `appUsageRecordCreate`, `appCreditCreate`, `appPurchaseOneTimeCreate`, `currentAppInstallation`. **VERIFY at Phase 10.**
- Bulk: `bulkOperationRunQuery`, `bulkOperationRunMutation`, `bulkOperationCancel`, staged uploads; `BulkOperation` JSONL. **VERIFY at Phase 4.**

### Rate limits / cost (VERIFY at use; section 9 backpressure)
- GraphQL **cost-based** throttling; `extensions.cost.throttleStatus { maximumAvailable, currentlyAvailable, restoreRate }`; rejects queries exceeding max cost (~1000); honor `retry-after`/throttle; **max page size 250** (`first`/`last`), cursor pagination `pageInfo { hasNextPage endCursor }`. (VERIFY exact numbers per version before relying.) 
- Webhook + Bulk + app-specific limits per https://shopify.dev/docs/api/usage/limits.

### App scaffolding (VERIFY)
- **Shopify CLI** app template; **React Router** based; `@shopify/shopify-app-react-router` (+ `/server`); `shopify app init --template=`; **recommended React Router template**; `shopifyApp({apiKey,apiSecretKey,appUrl,apiVersion,scopes,...})`; App Bridge embedded; session-token auth. Source: https://shopify.dev/docs/api/libraries-and-templates ; https://shopify.dev/docs/api/shopify-app-react-router/v4 . **Phase 1 implements.** `ApiVersion` enum exists; we pin `SHOPIFY_API_VERSION`.
- **Polaris** basic components only (section 5.2/12).
- Shopify current review checklist **VERIFY at Phase 11** (`shopify app security-check`... app review checklist; mandatory compliance webhooks; protected data). 

### Privacy / protected customer data (section 14; Phase 11)
Request only needed scopes; protected customer data needs Partner Dashboard approval (H3); honor redact/data-request; encrypted secrets; rate limits; SSRF protection on outbound URLs (Phase 11).

---

## Odoo — versions, transports, JSON-2, RPC

### Versions & hosting
- Supported here: **16, 17, 18, 19** (section 1.4; reference Odoo 16+); design allows 20/21/22. Edition Community + Enterprise. Hosting: **Odoo Online / Odoo.sh / self-hosted**.
- **External API access only on Custom pricing plans on Odoo Online** (not One App Free / Standard); blocked API/plan reported explicitly (section 6.3, C6). Source: Odoo 19 external_api.html note.
- Version detection: **`GET {base}/web/version`** → `{ version_info: [major,minor,patch,release,...], version }` e.g. `{"version_info":[19,0,0,"final",0,""],"version":"19.0"}` (Odoo 19 docs; `version_info` may have 5 or 6 items). Fallback legacy `common.version()` → `{ server_version, server_version_info, server_serie, protocol_version }`. `version()` on `common` **replaced by `/web/version`** on Odoo 19 (docs).
- Sources: https://www.odoo.com/documentation/{16.0,17.0,18.0,19.0}/developer/reference/external_api.html (retrieved 2026-11-30).

### Transport selection (section 6.1; verified; `OdooTransport` = `Json2Transport` + `JsonRpcTransport` + `XmlRpcTransport`)
Table from section 6.1 re-verified against Odoo 19 docs:
| Version | Legacy RPC (XML-RPC / JSON-RPC) | JSON-2 |
|---|---|---|
| 16,17,18 | active | absent |
| 19 | active, **deprecated** | active (**primary**) |
| 20,21 | active, deprecated | active |
| 22 (Online 21.1) | **removed** | active |
- **RPC removal:** XML-RPC `/xmlrpc/...` + JSON-RPC `/jsonrpc` **scheduled for removal in Odoo 22 (fall 2028) / Odoo Online 21.1 (winter 2027)**; services `common`,`db`,`object` all deprecated; other `@route(type='jsonrpc')` controllers not affected. **JSON-2 primary on 19+, RPC fallback** (section 6.1).
- **Auto-detect version → choose adapter;** if external API blocked by plan/hosting, **report exactly why** (E_ODOO_API_BLOCKED).

### Legacy XML-RPC (verified Odoo 16 + 19 docs)
- Endpoints `/xmlrpc/2/common`, `/xmlrpc/2/object`. `common.version()`, `common.authenticate(db, login, password_or_apikey, user_agent_env)`, `common.login(db,login,password)`. `object.execute_kw(db, uid, password_or_apikey, model, method, args, kwargs)`. 
- **API key can replace password** for RPC; key **hashed** server-side; deleted key unrecoverable → generate new (Odoo 16 docs). Odoo 19: API key required (docs use `bearer`); `res.users.apikeys.generate` / `revoke`. **Never log keys.**

### Legacy JSON-RPC (`JsonRpcTransport`; Odoo 16-19, deprecated 19+; not on 22)
- `POST {base}/jsonrpc`, `Content-Type: application/json`. Envelope `{"jsonrpc":"2.0","method":"call","params":{"service":"common|object|db","method":...,"args":[...]},"id":N}` → `{"jsonrpc":"2.0","id":N,"result":...}` or `{"error":{code,message,data}}`. Service `object.method="execute_kw"` args `[db, uid, key, model, method, args, kwargs]`. `common.version`/`common.authenticate`. (Odoo 19 docs "JSON-RPC Common/Database/Object service"; Odoo 16 docs XML-RPC + API keys; section 6.1 names JSON-RPC.) **Mark `jsonrpc` verified-via-official-docs; empirical run pending Docker (BLOCKERS B-DOCKER).**

### JSON-2 external API (Odoo 19+; verified Odoo 19 docs, 2026-11-30)
- **`POST {base}/json/2/{model}/{method}`**. 
- Headers: **`Authorization: bearer <API key>`** (required); `Content-Type: application/json` (+charset; required); **`X-Odoo-Database: <db>`** (optional; "only when domain isn't enough"); `User-Agent` recommended; `Host`. 
- Body JSON object: **`ids`** (array; **omitted for `@api.model` methods**); **`context`**; named method params; (`param`). `search_read` body `{domain, fields, ...}`. Example `POST /json/2/res.partner/search_read`. Odoo Online base `https://{DATABASE}.odoo.com/json/2`.
- API key management `POST /json/2/res.users.apikeys/generate` `{key, scope, name, expiration_date}` / `.../revoke` `{key}`; 10 keys/user default; key returned once. 
- Source: https://www.odoo.com/documentation/19.0/developer/reference/external_api.html .

### ORM operations (`OdooTransport`, section 6.1; verified `search_read`/`execute_kw` on 16/19 docs; `fields_get` available)
`searchRead`, `read`, `create`, `write`, `unlink`, `callMethod`, `searchCount`, `fieldsGet`, `search`, batching; `context`. `search_read(domain, fields, offset, limit, order)`. **Capability detection** `fields_get`, module list (`ir.module.module` `state=installed`), access rights (`check_access_rights`), multi-company, currencies, warehouses → `odoo_connections.capabilities` (section 6.3); features needing missing modules disabled with explanation. Timeouts; retries backoff+jitter; per-tenant concurrency/rate; redacted logs. **SSRF protection** (Phase 11).

### Odoo models (section 6.2; confirm with `fields_get` at runtime; availability varies by version/module)
`product.template`, `product.product`, `product.category`, `product.pricelist`, `product.attribute`, `product.attribute.value`, `res.partner`, `res.country`, `res.country.state`, `res.currency`, `sale.order`, `sale.order.line`, `account.move`, `account.move.line`, `account.payment`, `account.tax`, `account.fiscal.position`, `account.journal`, `account.bank.statement`, `account.bank.statement.line` (or journal entries for payouts; **VERIFY best payout model per version, Phase 6**), `stock.warehouse`, `stock.location`, `stock.quant`, `stock.lot`, `stock.picking`, `stock.move`, `stock.return.picking`, `delivery.carrier`, `res.company`, `ir.attachment`, `crm.lead`, `utm.*`, `res.users`, `res.groups`, `ir.module.module`. 
- Inventory source: `stock.quant` (on-hand; `reserved_quantity`; `available_quantity`); forecast `virtual_available` on `product.product` (VERIFY per version; I4 quantity type on-hand/free/forecast). 
- Lots/expiry: `stock.lot`, `product_expiry` module, `expiration_date`, `removal_date`, `use_date`, `alert_date` (VERIFY per version; I8). 
- **Invoicing on paid (O3):** `sale.order.action_confirm`, `_create_invoices()`/`action_create_invoices`, `account.move.action_post`, `account.payment` register-payment (`account.payment.register` wizard / `action_create_payments`; VERIFY per version, Phase 5/6). Credit notes `account.move` `move_type='out_refund'` reversal (VERIFY, Phase 6). 
- Source: section 6.2 + Odoo docs; `fields_get` at runtime.

### Odoo API key / DB facts
- `execute_kw` `kwargs`; `context`; `common.authenticate` returns uid or `false`. API user typically needs appropriate access groups; recommended dedicated `connector_api` user (**not** silently requiring a custom Odoo module — reference "no Odoo module required"; companion module OPTIONAL Phase 9).
- `db` name; multi-company `company_id`/`allowed_company_ids` context. 

---

## Reference app (parity source) — public only, NOT copied
- OdooSyncO – Odoo ERP Connector, Techspawn Solutions, `apps.shopify.com/synco-odoo-connector`; public docs `https://syncoconnector.com/docs`, FAQ `https://syncoconnector.com/#faq`, privacy `https://syncoconnector.com/privacy`. Re-read 2026-11-30. Launched 2025-08-29. Capabilities → `docs/PARITY_MATRIX.md`. **No proprietary code/text/branding/assets copied; independent implementation** (rule 0.6; user instruction). Owner material (H2) not supplied → `assumed` markers.
- Competitors checked (public listings, 2026-11-30): Webkul Odoo Connector `apps.shopify.com/shopify-openerp-connector`; TM Odoo Integration `apps.shopify.com/odoo-integrator`; OdooStream `apps.shopify.com/odoostream-odoosync-utility`; official Odoo `apps.shopify.com/odoo`. NOT called; NOT scraped for private data; only public listings.

## Docker images (Phase 0; verified hub.docker.com 2026-11-30)
`odoo:16`, `odoo:17`, `odoo:18`, `odoo:19` (also `16.0`...), `postgres:16`, `redis:7`. (Section 5.2 "VERIFY image tags".) 
Odoo modules installed: `sale_management stock account delivery crm website_sale point_of_sale mrp product_expiry stock_account`. Demo data `--without-demo=false`. Bootstrap `odoo shell` creates `connector_api` user + API key → git-ignored `.env.odoo`. 

## Local-stack framework facts (Phase 0 verified; Phase 1 implements)
TypeScript strict; Node LTS (here Node 24); npm workspaces; Vitest; ESLint flat; Prettier; Prisma + PostgreSQL; Redis + BullMQ (Phase 3); Zod (Phase 3); pino + OpenTelemetry + Sentry (later); Shopify CLI + `@shopify/shopify-app-react-router` (Phase 1, VERIFY then). `make verify` = lint + typecheck + unit + integration. `make migrate`. `make demo-env`.

## Phase 2 live verification (real Docker Odoo, 2026-12-02, `sg docker`, Compose V2, after `make demo-env` + repo bootstrap)
- **Odoo 16.0-20250909 / 17.0-20260908 / 18.0-20261124 → `jsonrpc`; Odoo 19.0-20261123 → `json2`.** `make check-odoo` `ok:true` ×4; `searchRead`+`searchCount`.
- **CRUD `res.partner` (create→read→unlink→assert gone) PASS on Odoo 16/17/18/19.** evidence `docs/phase2-crud-evidence.json`. temp `__connector_crud_*` removed.
- **Odoo 19 JSON-2 `create` binds `vals_list`** (live 422 error verified, fixed). JSON-2 `POST {base}/json/2/{model}/{method}`, `Authorization: bearer`, `X-Odoo-Database`. (base plan §6.1.)
- **Odoo ACL (Odoo16 source inspected in container):** `ir.model.access.check` uses `env.su` + `_get_allowed_models(mode)`; `_is_admin = _is_superuser(id==1) OR has_group('base.group_erp_manager')`; `_get_allowed_models` `@ormcache`; `base.group_system`≠model-access. Needs `base.group_erp_manager`+`base.group_partner_manager`. `res.partner` create allowed groups e.g. `base.group_partner_manager`. `res.users` groups field `groups_id`(≤18)/`group_ids`(19). `base.group_erp_manager`=Administration/Access Rights.
- **Bootstrap API key:** `res.users.apikeys._generate(None,name[,expiration])` 16/17 vs 18/19 `expiration_date`; 19 renews existing key; re-keying invalidates prior key. (repo `scripts/odoo/bootstrap_api_key.py`.)
- **B-DOCKER clearable** in this sandbox via `sg docker -c …` + `docker compose` v2.32.4 (D-020); not a persistent cross-shell proof.

## Phase 6–7 GraphQL Admin API (shopify-dev MCP validate, 2026-10, 2026-12-02)
- `shop.plan { publicDisplayName partnerDevelopment shopifyPlus }` — valid.
- `shopifyPaymentsAccount.payouts` — valid; scopes `read_shopify_payments` / `read_shopify_payments_accounts`.
- `metafieldsSet` — valid.
- `metaobjectUpsert` — valid; scopes `write_metaobjects`, `read_metaobjects`.
- `companies` — valid; scopes `read_customers`, `read_companies` (Plus/B2B).
- Sources: https://shopify.dev/docs/api/admin-graphql/2026-10/mutations/metafieldsSet ; https://shopify.dev/docs/api/admin-graphql/2026-10/queries/shopifyPaymentsAccount ; https://shopify.dev/docs/apps/build/custom-data (retrieved/validated 2026-12-02).

## Reference capability re-verification (2026-12-02)

Public pages re-read only; no proprietary code/text/branding/assets copied.

- **Orders:** real-time order create/update/cancel; paid orders → Odoo sale orders + invoices; shipping lines, tax/discount/price mapping, multi-currency, tips/import charges/duties, order edits, record-type/customer-handling/payment/refund rules. Source: https://syncoconnector.com/shopify-odoo-order-sync (2026-12-02).
- **Refunds:** Shopify refunds → Odoo credit notes; partial refunds; negative-quantity lines; line references; cancellation/restock behaviour. Source: https://syncoconnector.com/shopify-odoo-refund-sync (2026-12-02).
- **Accounting/payouts:** invoices/credit notes/payment terms/traceable refs; payout reconciliation for fees/duties/taxes/settlement matching. Sources: https://syncoconnector.com/shopify-odoo-accounting-sync ; https://syncoconnector.com/shopify-odoo-payout-reconciliation (2026-12-02).
- **Inventory:** two-way stock with configurable source of truth; Odoo→Shopify via `inventory_levels/update`; scheduled every 15 min; manual trigger; skip Shopify write when Odoo stock is zero/negative; Odoo product IDs linked to Shopify variants via metafields; queued/rate-limit deferral; periodic comparison. Source: https://syncoconnector.com/shopify-odoo-inventory-sync (2026-12-02).
- **B2B:** Shopify companies → Odoo companies/contacts, draft orders, catalogs, price lists, net-30/payment terms, credit limits, multi-company routing. Source: https://syncoconnector.com/shopify-b2b-odoo-erp (2026-12-02).
- **AI mapping:** deterministic code shortlists; AI selects/scores; **nothing is written until Save**; tax mapping by equal rate; carrier rules from 25 most-used titles; writable type-compatible Odoo fields on `sale.order`, `res.partner`, `product.product`; existing links respected; exact identifiers are not sent to AI; confidence floor. Source: https://syncoconnector.com/ai-shopify-odoo-sync (2026-12-02).
- **Other verified reference surfaces:** multi-store per-shop queues/config, POS orders/retail inventory/customers/taxes/refunds/fulfillment, monitoring/health, first-sync check, read-only Shopify Sidekick tools. Sources: https://syncoconnector.com/features ; https://syncoconnector.com/docs (2026-12-02).

## Shopify platform facts added (2026-12-02)

- **No payout webhook topic exists** in `WebhookSubscriptionTopic`; payouts must be polled. Source: https://shopify.dev/docs/api/admin-graphql/2026-10/enums/WebhookSubscriptionTopic (2026-12-02).
- **Shopify Events API (2026-10):** app config uses `[events] api_version="2026-10"` and `[[events.subscription]]` with `topic`, `actions`, `triggers`, `uri`, optional `query`/`query_filter`. Payload includes `fields_changed`; headers include `shopify-action`, `shopify-handle`, `shopify-topic`, `shopify-triggered-at`, `shopify-webhook-id`. Source: https://shopify.dev/docs/apps/build/events (2026-12-02).
- **Sidekick app extensions:** data extensions are read-only; mutations belong in action extensions with merchant confirmation. Source: https://shopify.dev/docs/apps/build/sidekick (2026-12-02).

## Odoo 18 facts added (2026-12-02)

- **Automated actions:** triggers include `Custom` and `External`; actions include `Send Webhook Notification`, `Execute Code`, `Create Record`, `Update Record`. Source: https://www.odoo.com/documentation/18.0/applications/studio/automated_actions.html (2026-12-02).
- **Expiration dates:** requires lots/serial tracking; configure/set dates/sell/view alerts/notifications. Source: https://www.odoo.com/documentation/18.0/applications/inventory_and_mrp/inventory/product_management/product_tracking/expiration_dates.html (2026-12-02).

## Shopify 2026-10 validation corrections (shopify-dev MCP, 2026-12-02)

- `Customer.email` → `defaultEmailAddress.emailAddress`; `Customer.phone` → `defaultPhoneNumber.phoneNumber`; `Customer.addresses` deprecated/250-limited → `addressesV2` (`addresses` is a `MailingAddress` list, not a connection).
- `ProductVariant.barcode` → `barcodes`; `productSet` product `variants` is a connection (`variants(first:10){nodes{id}}`).
- `collectionAddProducts` → `collectionUpdate` with `inclusion.selectionsToAdd`.
- `orderCancel` argument `refund` → `refundMethod`; `CustomerUpdateInput` → `customerUpdate(input: CustomerInput!)`.
- `paymentTermsCreate` requires `referenceId: ID!`.
- Deprecated/reported: `Publication.name`, `Market.enabled`, `Payout.gross`.
- Validated 2026-10 operations include: `productSet`, `stagedUploadsCreate`, `publishablePublish`, `inventorySetQuantities`, `inventoryAdjustQuantities`, `fulfillmentCreate`, `fulfillmentTrackingInfoUpdate`, `refundCreate`, `draftOrderCreate`, `draftOrderComplete`, `orderCancel`, `orderMarkAsPaid`, `orderUpdate`, `orderEditBegin/AddVariant/Commit`, `returnCreate`, `customerCreate/Update/Set`, `metafieldsSet`, `metafieldDefinitionCreate`, `metaobjectUpsert`, `translationsRegister`, `paymentTermsCreate`, `catalogCreate/Update`, `companyLocationAssignTaxExemptions`, `webhookSubscriptionCreate`, `bulkOperationRunQuery`, `bulkOperationRunMutation`.
- Sources: https://shopify.dev/docs/api/admin-graphql/2026-10 (2026-12-02).

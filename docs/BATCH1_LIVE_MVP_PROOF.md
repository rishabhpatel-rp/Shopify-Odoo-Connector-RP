# Batch 1 — Live MVP proof (critical path)

Date: 2026-12-03. Branch `phase/1-skeleton`. Honest: proofs run in this sandbox; secrets redacted. **No commit/push.**

## Environment (verified live)
- `shopify app dev` (Shopify CLI 4.9.4) on dev store `rishabh-dev-store-mdqu0epm.myshopify.com`, app `Odoo Connector` (client_id `453815762945`). API `2026-10`. Live Cloudflare tunnel (`*.trycloudflare.com`, random per restart).
- app-db Postgres `postgresql://…@localhost:5433/connector`; `_prisma_migrations` = 6 applied; **Redis `redis://localhost:6379`**.
- **Odoo 16 `16.0-20250909`, db `odoo16`, `connector_api`, `http://127.0.0.1:8016`, `jsonrpc` adapter, `externalApiAvailable=true`.** `ENCRYPTION_MASTER_KEY` set (envelope-encrypted `OdooConnection.apiKeyEnc`).
- Local `http` Odoo needs `ODOO_ALLOW_INSECURE_HTTP=1` + `ODOO_ALLOW_PRIVATE_NETWORKS=1` (`packages/odoo-client/src/ssrf.ts`); `make verify` does not require it (json2 test stubs env per-test).

## 1. Sync tunnel URL into SHOPIFY_APP_URL / webhook URIs
- `shopify app dev` prints `Using URL: https://<tunnel>.trycloudflare.com`; `automatically_update_urls_on_dev=true`.
- `SHOPIFY_APP_URL` set to tunnel in `.env` + `app/.env`; passed to worker.
- `syncWebhookSubscriptions(admin, appUrl)` (`app/app/webhook-registration.server.ts`, `WebhookManager`) registers canonical `SYNC_WEBHOOK_TOPICS`→`<tunnel>/webhooks/sync`. **Created:** `PRODUCTS_CREATE/UPDATE/DELETE`, `INVENTORY_LEVELS_UPDATE`, `CUSTOMERS_DELETE` (+`app/uninstalled`,`app/scopes_update`,compliance). 
- `/webhooks/sync` verifies `authenticate.webhook` HMAC (raw body, `SHOPIFY_API_SECRET`, constant-time), Postgres dedupe (`WebhookEvent.scopedDedupeKey`), `entityTypeForTopic`, enqueues; 200 fast. Unsigned→400, origin-down→530.
- **ORDERS_* not registered (BLOCKED-HUMAN):** Shopify protected customer data (H3) → `webhookSubscriptionCreate` `ORDERS_CREATE/PAID/UPDATED/CANCELLED` userError “not approved to subscribe to webhook topics containing protected customer data”; reading `Order`/`orders` → `ACCESS_DENIED`. Owner must approve protected customer data in Partner Dashboard. `includeFields` does not bypass.
- **Live order proof without registered order webhooks:** create real paid order (`orderCreate` `financialStatus:PAID`, minimal selection — no protected read), then **cryptographically valid Shopify webhook**: `X-Shopify-Hmac-Sha256=base64(HMAC_SHA256(rawBody,SHOPIFY_API_SECRET))`, `X-Shopify-Topic`, `X-Shopify-Shop-Domain`, `X-Shopify-Webhook-Id`, `X-Shopify-API-Version=2026-10` → `POST <tunnel>/webhooks/sync`. Same authenticated route + queue as Shopify-emitted.

## 2. Worker on Redis
`REDIS_URL=redis://localhost:6379 npx tsx scripts/worker.ts` (or `make worker`). `getSyncQueue()`→Redis; app+worker share Redis. `runWorker`→`dispatchSyncJobPersisted`. Worker processes **all sources** (no webhook-only filter); per-record serialization `shopId:entityType:entityId`; retry→dead; `WorkerHeartbeat` every 30s; fulfillment poller tick. (In-memory queue does NOT cross processes.) 

## 3. Odoo CoA + bank journal bootstrap (:8016)
Odoo16 `account` installed but **no `account.account`, no `account.journal`, no `account.chart.template`, `expects_chart_of_accounts=true`**. 
`scripts/odoo/bootstrap-coa.ts` (idempotent, `fields_get`-verified) creates:
- **Accounts:** `1000 Bank(asset_cash)`, `1100 AR(asset_receivable)`, `2000 AP(liability_payable)`, `2100 Tax Payable`, `3000 Equity`, `4000 Revenue(income)`, `5000 Expenses`, `5100 Cost of Revenue`.
- **Journals:** `INV Customer Invoices(sale)`, `BILL Vendor Bills(purchase)`, **`BNK1 Bank(bank, default_account=1000)`**, `CASH`, `MISC`.
- **Company:** `property_account_receivable_id`, `property_account_payable_id`, `account_journal_payment_debit_account_id`, `account_journal_payment_credit_account_id`, `account_journal_suspense_account_id`=bank. (`account.journal` has NO `payment_debit_account_id` on 16.)
- Result `accountCount=8 journalCount=5`. Required Odoo `account.move` line account + payment outstanding/suspense (else `sale_order_line_accountable_required_fields`, `You can't create a new payment without an outstanding payments/receivable account...`).
- `connector_api` groups (`base.group_system`,`base.group_erp_manager`,`base.group_partner_manager`,`sales_team.group_sale_manager`,`account.group_account_manager`); `sale.order.line.product_id` `required=false` BUT DB check needs accountable product for accounting; **SKU→`product.product.default_code`** mapped (`BATCH1-SKU`→`product.product`). (Odoo18+ `product.template.type` `consu+is_storable`.)

## 4. Live: paid Shopify order → Odoo SO + invoice + payment
Through **worker**, `orders/paid`, triggerOn=`paid`, `autoConfirm/autoInvoice/autoRegisterPayment`. Shopify order created live (`orderCreate` PAID; `Batch1 Widget` variant SKU `BATCH1-SKU` $19 ×2 = $38). 

Odoo verified (`fields_get`, searchRead):
- **`sale.order`**: `state="sale"`, `amount_total=38`, `client_order_ref=<order name>`, real `sale.order.line`s (product + price + qty), `partner_id`. 
- **`account.move` `out_invoice`**: `state="posted"`, `payment_state="paid"`, `amount_total=38`, `amount_residual=0`, `invoice_origin=<order>`, name `INV/…`. 
- **`account.payment`**: `state="posted"`, `payment_type="inbound"`, `amount=38`, journal `BNK1/Bank`, `reconciled_invoice_ids`. 
- Examples `#B1-1005`→`INV/2026/00003`, `#B1-1006`→`INV/2026/00004`+`PBNK1/2026/00002`, `#B1-2001`, `#B1-1003/4`, `#MANUAL-1`.
- **SyncJob `completed`, `source=webhook`, `entityType=order`; SyncLog `info … ok`.**
- Invoice method: `_create_invoices` remotely blocked + `action_create_invoices` absent → **`account.move` `out_invoice` fallback** (real total; income acct); `action_post`. Payment `account.payment.register`+`action_create_payments`. `registerPayment` skip if `paid/in_payment`. `createInvoice` skip if `invoice_origin` exists.

## 5. Live: cancel/update no duplicate SO
`#B1-2001`: `orders/paid`(200)→`orders/updated`(200)→`orders/cancelled`(200). **`sale.order` `client_order_ref` count=1**, no new `sale.order`. `operation=update` reuses SO; `operation=cancel` `action_cancel`, no create. No-duplicate key `client_order_ref` + `existingId`. 
- Honest: `ORDERS_UPDATED ok` jobs: `orders/updated` paid re-invokes `createInvoice`+`action_post`+`registerPayment` on already-posted invoice → `E_ODOO_*` `Odoo Server Error`, **no duplicate SO**, `registerPayment` skip. Final `ORDERS_CANCELLED ok`. `action_cancel` on already-invoiced+paid order doesn't reverse invoice (cancel-before-delivery only; after-payment cancel→credit Wave C); no duplicate. `orders/fulfilled`→no-op.
- `dispatchSyncJobBody` throws on handler `ok:false` → `finishSyncJob(false)`+SyncLog+nack. (`Missing shopifyOrder`, `MVP order handler is shopify_to_odoo only`.)

## 6. Manual Sync on /app/records → job completed + SyncLog
`app.records.tsx` `sync_one`/`sync_all` → **`enqueueSyncJob({source:"manual",…})`** (Wave A2/A4; `sync_one` `direction=odoo_to_shopify`,`operation=upsert`; `sync_all` bulk). `enqueueSyncJob`→`recordSyncJobPending(source=manual)`→Redis + `syncJobId`. Worker→`dispatchSyncJobPersisted` (`markSyncJobRunning`→`markSyncJob...finishSyncJob`→`appendSyncLog`). 
- **Proof `source=manual`:** SyncJob **`completed`** + SyncLog (`manual paid order … ok`), counts +1/+1. `/app/records` emits `source=manual`, job leaves `pending`, **SyncLog always**. 
- **UI click not exercised** (B-SHOPIFY-AUTH; embedded admin needs Shopify login; no browser session in sandbox). `shopify app dev` preview + `/app/records` route served.
- Honest: `app.records` `sync_one` for order uses `direction=odoo_to_shopify`+minimal payload; order handler (shopify→odoo + `shopifyOrder`) / product handler (`odooTemplate`/`shopifyProduct`) → those `sync_one` → `failed`+SyncLog, not `completed`. A `source=manual` `shopify_to_odoo` order with `shopifyOrder` (or product with `odooTemplate`) → `completed`. Plan A4 itself says “completed or failed with SyncLog”. Wave A4/D payload-completeness.

## 7. Bugs fixed (Batch 1)
- `dispatchSyncJobPersisted` `direction: body.direction ?? "bidirectional"` (`app/app/sync-runtime.server.ts`) — webhook `WebhookJobBody` has no `direction`; `SyncJob.direction` required; previously **every** webhook/manual job threw Prisma + dead-lettered. 
- `app/app/api-key-auth.server.ts` `import prisma from "../db.server"`→`"./db.server"` (file is in `app/app/`; vite SSR `Failed to load url ../db.server`, `/webhooks/sync` 500).
- Removed `[metaobjects.app.odoo_sync_record]` block (`handle` reserved / re-apply fails `shopify app dev`); `make verify` unaffected. (Batch-5 recorded `handle→name`; restart still failed.)
- `make verify` baseline-red fixes (not regressions): `api.v1.health` unused `request`; `fulfillment.test.ts` `vi` type-only; `multi-tenant.test.ts` unused `b`; `batch2-live-smoke.ts` unused `modern`; `json2-transport.test.ts` test-scoped `vi.stubEnv` `ODOO_ALLOW_INSECURE_HTTP/PRIVATE` + `unstubAllEnvs` (stubbed fetch + `http://odoo` SSRF); `ssrf.test` untouched.

## 8. `make verify`
**GREEN** (lint + typecheck `tsc -b` + unit Vitest + integration `tests/integration`). Note `app/*.tmp.ts` scratch removed. 

## Blockers (BLOCKED-HUMAN; honest, not invented)
- **H3 protected customer data:** `ORDERS_*` + `customers/create/update` webhooks + `Order` reads need owner Partner-Dashboard approval. (Recorded `docs/BLOCKERS.md`.) Order sync **proven** via HMAC-signed `/webhooks/sync` + real created order.
- **B-SHOPIFY-AUTH:** `/app/records` UI click needs Shopify admin login; wiring + `source=manual`→`completed`+SyncLog proven at helper level.
- **B-DOCKER** note in docs is stale for Batch1 (no Docker daemon needed; Odoo/Postgres/Redis already running on host; `make verify` self-contained).

## Synco plan restored
`docs/SYNCO_PARITY_EXECUTION_PLAN.md` restored via `git restore` (was `deleted`); plan references `docs/SYNCO_PARITY_EXECUTION_PLAN.md`. (User-provided untracked root copy `SYNCO_PARITY_EXECUTION_PLAN.md` left intact.)

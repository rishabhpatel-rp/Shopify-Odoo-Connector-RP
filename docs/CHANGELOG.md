# CHANGELOG — one-by-one every change (what AI changed in git)

**Append-only.** Newest at top. **No commits/pushes yet** (user requirement 4; pending owner approval). Branch `phase/0-environment`. This file + `docs/PROJECT_FLOW.md`. 

## [2026-12-03] Implement docs/UX_UI_IMPROVEMENT_PLAN.md

- **modified `app/app/routes/app.tsx`** — Nav IA reduced to 10 primary `s-link` children; Audit/Conflicts/Reports reachable from Dashboard/Status/Logs; Settings label; no wrappers.
- **modified `app/app/routes/app._index.tsx`** — no `inlineSize="large"`; worker heartbeat; connection badge mapping; reordered checklist; `Queue full sync`; bordered metric cards with `s-box` + links; `listSlot="primary"`; hydration-safe display; `s-empty-state`.
- **modified `app/app/routes/app.connection.tsx`** — replaced native buttons with `s-button`; hidden `intent`; test/save; prefill; re-test saved; key rotation; disconnect confirmation; status badge; Odoo 16–19 note.
- **modified `app/app/routes/app.settings.tsx`** — single Save all; removed per-entity native submit; merchant payout wording; `Polling schedule (worker)`.
- **modified `app/app/routes/app.mappings.tsx`** — `s-button` tabs; Polaris forms; `s-empty-state`; `listSlot="primary"`; same-tab `redirect`; Odoo verify; disable/delete.
- **modified `app/app/routes/app.records.tsx`** — `listSlot="primary"`; short Shopify id; `s-link` deep links; `s-empty-state`; Sync/Unlink; no raw `<a>`.
- **modified `app/app/routes/app.logs.tsx`** — `s-table`; `listSlot="primary"`; full messages; time range; preserved filters; Export CSV; Conflicts; `s-empty-state`.
- **modified `app/app/routes/app.audit.tsx`** — `s-link`; `listSlot="primary"`; `s-empty-state`.
- **modified `app/app/routes/app.status.tsx`** — overall health; worker active/stopped; jobs pending in app DB; audit/conflicts; `listSlot="primary"`.
- **modified `app/app/routes/app.imports.tsx`** — `s-date-field`; controlled entity; merchant copy; neutral badge.
- **modified `app/app/routes/app.matching.tsx`** — `%` + method label; `listSlot="primary"`; unlink; empty `s-empty-state`; no invalid `info` tone.
- **modified `app/app/routes/app.rules.tsx`** — placeholder example (not prefilled); JSON required; `listSlot="primary"`; removed duplicate settings table; link to Settings.
- **modified `app/app/routes/app.conflicts.tsx`** — `listSlot="primary"`; removed duplicate error table; link to Logs.
- **modified `app/app/routes/app.reports.tsx`** — `s-button`; no raw HTML; `inlineSize="small"`.
- **modified `app/app/globals.d.ts`** — `s-link` `key`/`target`; kept `rel` for App Bridge `rel="home"`; note `s-link rel` is not `noopener`.
- **kept `app/app/root.tsx`** — hardened 966px CSS; no `inlineSize="large"`.
- **Verification:** `make verify` PASS; `npm run typecheck --workspace=app` PASS; `npm run build --workspace=app` PASS; `shopify-dev_validate` Polaris v2.0 valid; no raw `<a>`/`<button>`/`s-data-table`/`inlineSize="large"`; no commit.

## [2026-12-03] Batch 6 — Hardening toward ship (Phase 8–11, still AI-alone); no commit

### Phase 8 — CSV reports + import resilience
- **added `packages/sync/src/csv.ts`** — RFC4180 `toCsv`/`objectsToCsv`, quoting, CRLF, `Date`→ISO, null→empty, **formula-injection defense**.
- **added `packages/sync/src/reports.ts`** — `syncJobsToCsv`/`syncLogsToCsv`/`entityLinksToCsv`/`conflictsToCsv`/`importRunsToCsv`, `countBy`, `summarize`, `csvResponseHeaders`; row count == input ("reports match DB counts"); no secrets. **added `csv.test.ts`,`reports.test.ts`.**
- **added `app/app/routes/app.reports.tsx`** + **`app.app.routes/app.reports.csv.tsx`** — `/app/reports` + `GET /app/reports.csv?type=...`, `authenticate.admin`, tenant shopId, `MAX_ROWS=50_000`, `E_REPORT_UNKNOWN_TYPE`. **added `app.reports` nav-safe route.**
- **added `packages/sync/src/import-runner.ts`** — resumable `ImportRun` `processImport`/`createImportRun`/`pauseImport`/`resumeImport`/`cancelImport`, `ImportStore`, `MemoryImportStore`; per-item+page checkpoint; applied-id **no-duplicate resume**; per-item failure isolation; pause/resume/cancel; shopId; recount; `E_IMPORT_*`. **added `import-runner.test.ts` (import resilience).**
- **added `app/app/prisma-import-store.server.ts`** `PrismaImportStore`. **modified `app.app.routes/app.imports.tsx`** start/pause/resume/cancel + durable list. 
- exported CSV/reports/import-runner from `packages/sync/src/index.ts`.

### Phase 9 — companion module scaffold + signed-push + alerts + PERFORMANCE
- **added `odoo_module/shopify_connector_bridge/**`** `__manifest__.py`,`__init__.py`,`models/`,`controllers/`,`data/ir_cron.xml`,`security/ir.model.access.csv`,`README.md`; `x_shopify_id`+index; `shopify.bridge.queue` retry; `_cron_retry_pending`; signed create/write/unlink; `/shopify_bridge/ping`; `_inherit`; `@api.model_create_multi`; no proprietary. 
- **added `packages/sync/src/bridge/signed-push.ts`** + test — `verifyBridgePush`, `verifyBridgeSignature`, `signBridgePayload`, `MemoryBridgeReplayStore`, `BridgeReplayStore`, `bridgeModelToEntityType`, `bridgeActionToOperation`, `E_BRIDGE_*`. 
- **added `app.app.routes/webhooks.bridge.tsx`** `POST /webhooks/bridge` signed-push; `enqueueSyncJob`. 
- **added** `generateBridgeSecret`/`encryptBridgeSecret`/`decryptBridgeSecret`/`rotateBridgeSecretEnvelope` (`odoo-client`); `OdooConnection.bridgeSecretEnc`.
- **added `packages/sync/src/alerts.ts`** + test — `AlertDispatcher`, senders, `Alert`, `E_ALERT_*`, `isFailureSpike`/`isQueueStuck`/`isWebhookLag`, `E_ALERT_EMAIL_NOT_CONFIGURED`. 
- **added `app.app.alerts.server.ts`** `PrismaAlertStore`,`emitAlert`,`emitSyncFailureAlert`; **modified `app.app.sync-runtime.server.ts`** wire alert on sync failure. 
- **added Prisma `Alert`** + migration. **added `docs/PERFORMANCE.md`.**

### Phase 10 — multi-store/multi-company isolation + public API stubs (no billing)
- **modified `packages/sync/src/handlers/types.ts`** `HandlerContext.companyId`, `OdooSyncPort.companyId`. **modified `app.app.sync-runtime.server.ts`** per-shop `companyId`, `resolveOdooStoredConnection`. 
- **added `packages/sync/src/multi-tenant.test.ts`.**
- **added `packages/sync/src/api-keys.ts`** + test — `hashApiKey`,`generateApiKey`,`constantTimeEqualHex`,`hasScope`,`verifyApiKey`,`RateLimiter`,`E_API_KEY_*`. 
- **added `app.app.api-key-auth.server.ts`** `PrismaApiKeyStore`,`requireApiKey`,`createApiKey`. **added routes `api.v1.health`/`api.v1.status`/`api.v1.sync-jobs`/`api.v1.webhooks`** (501 stub). **added Prisma `ApiKey`. NO billing.**

### Phase 11 — privacy/uninstall + SSRF + security + Snyk
- **added `app.app.privacy.server.ts`** `dbPrivacyHooks`,`redactShop`,`deleteCredentials`,`requireShop`. **modified `webhooks.compliance.tsx`,`webhooks.app.uninstalled.tsx`** real hooks + webhook removal (`webhookSubscriptionDelete` validated 2026-10). **added Prisma `PrivacyRequest`.** `E_PRIVACY_*`.
- **added `app.app.privacy.server.test.ts`.**
- **added `packages/odoo-client/src/ssrf.ts`** + test (62) — `assertSafeOdooUrl`,`resolveAndAssertSafe`,`isBlockedIp`,`ssrfPolicyFromEnv`,`E_ODOO_SSRF_BLOCKED`; wired `httpJson`+`safeFetch`. **modified `xml-rpc-transport.ts`,`http.ts`,`retry.ts`,`index.ts`.** `E_ODOO_SSRF_BLOCKED`. 
- **modified `app.app.entry.server.tsx`** Code-injection hardening. 
- **added `docs/SECURITY.md` draft.** 
- **Snyk**: `snyk_snyk_sca_scan`,`snyk_snyk_code_scan`,`npx snyk test --all-projects`,`npx snyk code test`,`npm audit`. **added `package.json` overrides** `tinypool@2.1.2`,`deepmerge-ts@8.0.0`,`effect@3.22.1`. 13→7 moderate, no critical/high; HIGH fixed. residual documented. `snyk_snyk_send_feedback`.

### Prisma / infra / docs
- **modified `prisma/schema.prisma`** `Alert`,`ApiKey`,`PrivacyRequest`. **added `prisma/migrations/20261203090000_batch6_alerts_apikey_privacy`.** `prisma generate`. `prisma validate`. 
- **modified `vitest.integration.config.ts`** test-only SSRF opt-in env. **fixed `json2-transport.test.ts`** SSRF stub env (pre-existing concurrent test; no logic change). 
- **fixed pre-existing typecheck** `refunds-partial-cancel.test.ts`,`refunds.ts` (masked by incremental cache), `E_SSRF`. **`make verify` PASS.**
- **modified `Makefile`** removed duplicate `poll-fulfillment`/`poll-payouts`. 
- **docs**: `PHASE_REPORT_8/9/10/11`, `PERFORMANCE`, `SECURITY`, `ERROR_CODES`, `VERIFIED_FACTS`, `DECISIONS`, `BLOCKERS`, `PARITY_MATRIX`, `CHANGELOG`.
- **No commit/push** (req4). No proprietary. No billing. Concurrent additive agent noted.

Format: `### [date] [phase] summary` then bullets `added/modified/removed path — what`.

---

## [2026-12-03] Batch 2 — Fulfillment + catalog/stock smoke

**Scope:** wire fulfillment poller into worker/scheduler; live Odoo picking→Shopify fulfillment+tracking; live product upsert (2nd sync no duplicate template); live inventory adjust (quant by product+location); live customer email match + delete safety; `shopify-dev_validate` fulfillment ops (2026-10). **No commit/push** (owner not asked).

### Fulfillment poller + scheduler
- **modified `scripts/pollers/fulfillment-poller.ts`** — extracted exported `runFulfillmentPollOnce` (no top-level side effects; direct-run guard); scans Odoo `stock.picking` `state=done` since per-shop `SyncSetting.options.fulfillmentCursor`; maps order via `EntityLink`(odooModel=sale.order, odooId=sale_id[0]) / `origin` / `sale_id`; **no fake GID**; resolves real `order.fulfillmentOrders`; **filters `FulfillmentOrderStatus` to `OPEN`+`IN_PROGRESS`**; enqueues `source=schedule entityType=fulfillment`; persists cursor; **per-shop error isolation**.
- **modified `scripts/worker.ts`** — **wired fulfillment poller into worker scheduler** `FULFILLMENT_POLL_INTERVAL_MS` (default 60000, `off`/`0` disable, non-overlapping, once at startup + interval, cleared on shutdown); `parseIntervalMs` exported; `main()` direct-run guard.
- **added `tests/unit/worker-scheduler.test.ts`**; **added `packages/sync/.../fulfillment.test.ts`** cases (tracking, no-fake-GID, nested userErrors, FO filter).
- **Makefile** `poll-fulfillment` retained (`make poll-fulfillment`); scheduler in `make worker`.

### Fulfillment handler
- **modified `packages/sync/src/handlers/fulfillment.ts`** — `FULFILLABLE_FULFILLMENT_ORDER_STATUSES`, `filterFulfillableFulfillmentOrders`; `E_MAPPING_FULFILLMENT_ORDER_MISSING`; `trackingInfo{company number url}` in `fulfillmentCreate`; Odoo `carrier_tracking_ref`→number, `carrier_id`→company; nested + top-level `userErrors`.
- **Shopify GraphQL `shopify-dev_validate` ✅ 2026-10** for `fulfillmentCreate(FulfillmentInput!)` + `order.fulfillmentOrders`. Recorded `docs/VERIFIED_FACTS.md`.
- **modified `app/shopify.app.toml` + `docs/SCOPES.md`** — add `read_merchant_managed_fulfillment_orders`,`write_merchant_managed_fulfillment_orders`.

### Catalog / stock / customers (live Odoo 16/17/18/19)
- **modified `packages/sync/src/handlers/products.ts`** — `templateFromShopify(view, odooMajorVersion)` cross-version `product.template.type` (`product` vs Odoo18+ `consu`+`is_storable`); **2nd sync no duplicate template**.
- **modified `packages/sync/src/handlers/types.ts` + `packages/sync/src/ports.ts`** — `OdooSyncPort.odooMajorVersion`; `odooSyncPortFromTransport(transport, major)`.
- **modified `app/app/sync-runtime.server.ts`** — pass `capabilities.major`; fix lint `enqueueSyncJob` re-export.
- **Inventory** (`packages/sync/src/handlers/inventory.ts` already D2) verified live **quant domain `product_id`+`location_id`, never location-only; `write quantity`; no cross-product writes; `E_MAPPING_LOCATION_MISSING`.**
- **modified `packages/sync/src/handlers/customers.ts`** — **customers/delete planned + archived (`active=false`) even when unmapped; NEVER create**; match EntityLink→email `=ilike`→phone→create.

### Odoo transport fix (`@shopify-odoo/odoo-client`)
- **modified `packages/odoo-client/src/json2-transport.ts`** — **Odoo 19 JSON-2 `write` → `{ids, vals}`; `create` → `{vals_list}`; `executeKw` write→`vals`, create→`vals_list`, `callMethod` numeric-id-list→`ids`.** Previously `write` flattened keys → `422 missing required argument 'vals'`. `JsonRpcTransport` (16/17/18) untouched. **added `packages/odoo-client/src/json2-transport.test.ts`.**

### Smoke evidence + docs
- **added `scripts/smoke/batch2-live-smoke.ts`** — live smoke vs real Odoo: product upsert no-dup, inventory adjust, customer email-match+delete-safety, Odoo picking-done→fulfillment+tracking; spy Shopify FO. `npm` script not required; `npx tsx scripts/smoke/batch2-live-smoke.ts`.
- **docs** `docs/VERIFIED_FACTS.md` (Batch 2 facts + URLs, live 2026-12-03), `docs/PARITY_MATRIX.md` §7 rows updated (fulfillment/products/inventory/customers/scopes).
- **`make verify` GREEN**: lint 0 errors, typecheck, unit + integration. **Honest limits:** `fulfillmentCreate` not executed against a live Shopify order in sandbox — app lacks protected-customer-data approval (`ACCESS_DENIED` Order/Customer); GraphQL schema-validated; Odoo side live. Live-Odoo smoke on sandbox required granting `stock.group_stock_user` + `sales_team.group_sale_salesman` to `connector_api` (+Odoo restart) — not a connector change.

---

## [2026-12-03] Dashboard-first app home + UI refresh

- **modified `app/app/routes/_index/route.tsx`** — removed the shop-domain + Log in landing screen; `/` now redirects to `/app` (preserving query params) so the dashboard is the base screen. Shopify auth remains on `/app`.
- **modified `app/app/routes/app.tsx`** — cleaner App Bridge navigation; `Dashboard` first; clearer labels (`Connection`, `Sync settings`, `Sync status`, etc.).
- **modified `app/app/routes/app._index.tsx`** — redesigned dashboard: `inlineSize="large"`, page accessory status, primary/secondary actions, store summary, setup checklist, responsive sync-health metric cards, linked-records table, recent-errors table, empty states.
- **modified `app/app/routes/app.logs.tsx`** — replaced invalid `s-data-table` with `s-table`; dead-letter retry actions rendered as real forms/buttons; `s-select options` replaced with `s-option`; empty state.
- **modified `app/app/routes/app.mappings.tsx`** — replaced invalid `s-data-table` with `s-table`; `s-empty-state`; numeric fields use `s-number-field`; enabled badges.
- **modified `app/app/routes/app.audit.tsx`** — replaced invalid `s-data-table` with `s-table`; severity badges.
- **modified `app/app/routes/app.conflicts.tsx`** — replaced raw paragraphs with tables + empty states.
- **modified `app/app/routes/app.rules.tsx`** — replaced raw paragraphs with table + empty state + action.
- **modified `app/app/routes/app.imports.tsx`** — replaced raw paragraphs with table + empty state + status badges.
- **modified `app/app/routes/app.matching.tsx`** — replaced raw paragraphs with tables + empty states.
- **modified `docs/VERIFIED_FACTS.md`** — appended Shopify App Home UI facts + validated `OdooConnectorShop` GraphQL (URLs + date 2026-12-03).
- **modified `app/app/prisma-import-store.server.ts`** — fixed `../db.server` → `./db.server` so production build resolves Prisma client (unblocks `npm run build --workspace=app`; pre-existing untracked file, not part of dashboard UI).
- **Verification:** `shopify-dev_validate` (`polaris-app-home` v2.0) VALID for `s-page/s-section/s-grid/s-box/s-banner/s-button/s-empty-state/s-table/s-app-nav/s-select/s-option`; `admin` `OdooConnectorShop` VALID. `npm run lint` 0 errors (pre-existing warnings only). NOTE: `npm run build --workspace=app` PASS. `make verify` is blocked at `npm run typecheck` by pre-existing `packages/sync` errors; `npm test` also has 3 pre-existing failures in `packages/sync`. `npm run typecheck --workspace=app` has pre-existing gaps in other app/`packages/sync` files. No commit.

## [2026-12-03] Batch 3 — Refunds + payouts + polling

- **Live refund → Odoo credit note** `packages/sync/src/handlers/refunds.ts` rewritten: raw `refunds/create`→`RefundSyncPayload`; ONE `account.move` `move_type=out_refund` + nested `invoice_line_ids`; per-unit `price_unit` (`subtotal/quantity`, new `refundUnitPrice`); shipping_refund line; `reversed_entry_id` (Odoo invoice via `sale.order.invoice_ids` / payload / shop-scoped EntityLink); `partner_id`; sale `journal_id`; `currency_id`; `ref`; `invoice_origin`; best-effort `action_post` (draft remains on failure); `restock`→`stock.return.picking` when `createReturnPicking` (+`product_id`, honest skip); `cancelMode=before_delivery`→`sale.order.action_cancel` no credit note. Removed separate `account.move.line` creates.
- **EntityLink resolution** `packages/sync/src/handlers/types.ts` `HandlerContext.resolveEntityLink?`; `app/app/sync-runtime.server.ts` wires shop-scoped `findEntityLink`.
- **cancel-before-delivery** `packages/sync/src/handlers/orders.ts`: `orders/cancelled`→cancel SO; `triggerOn=paid` no longer blocks cancel; `sale.order.delivery_status='full'`→skip cancel + credit/return note; no partner created on cancel; cancel check before partner resolution.
- **Payout poller wiring** `scripts/pollers/payout-poller.ts`: validated `ShopifyPaymentsPayouts` (2026-10); PAID only; since `payoutCursor`; idempotent skip `EntityLink(entityType=payout)`; fees/refunds/net lines; `payout.enabled && pollEnabled`; scope gate `read_shopify_payments`/`read_shopify_payments_accounts`/`read_shopify_payments_payouts` + `currentAppInstallation.accessScopes` + env; scope note; cursor persist; **dry-run** (`options.dryRun`, `--dry-run`, `PAYOUT_DRY_RUN`); `make poll-payouts`. Fixed scope name (`read_shopify_payments_payouts`, was `read_shopify_payments`-only) + currency.
- **Dry-run passthrough** `SyncQueueJobBody.dryRun`; `dispatchSyncJobBody`→`contextFactory(...,{dryRun})`; `buildHandlerContext dryRun`; `enqueueSyncJob dryRun`. Payout handler dry-run returns **balanced** journal (`journalBalanced`).
- **Payout UI** `app/app/routes/app.settings.tsx`: payout `pollEnabled` + `dryRun`, options preserved (cursor not clobbered).
- **Odoo `write_date` poller** `packages/sync/src/pollers/odoo-write-date.ts` + `scripts/pollers/odoo-write-date-poller.ts`: Odoo→Shopify entities (product/customer/inventory), `write_date>=cursor`, naive-UTC convert, per-entity cursor `SyncSetting.options.odooWriteDateCursor`, direction filter, shop-scoped idempotent `schedule`, shaped payloads; `make poll-odoo-write-date`.
- **Fixtures** `packages/sync/src/fixtures/refunds-partial.webhook.json`, `orders-cancelled-before-delivery.webhook.json`.
- **shopify-dev validate** payouts + `currentAppInstallation.accessScopes` queries VALID 2026-10; **required scopes `read_shopify_payments`/`read_shopify_payments_accounts`**; **scope note**: payments scopes NOT in `app/shopify.app.toml`, protected-data approval BLOCKED-HUMAN (`docs/SCOPES.md`,`docs/BLOCKERS.md`).
- **Odoo verified** live `fields_get` 16/19 (`account.move`,`account.move.line`,`sale.order.delivery_status`,`stock.return.picking(.line)`,`invoice_ids`,`currency_id`,`action_post`,`action_cancel`,`out_refund`,`write_date`); `docs/VERIFIED_FACTS.md` Batch 3. **`currency_code`→`currency_id`** fix.
- **Tests** `refunds-partial-cancel.test.ts`, `pollers/odoo-write-date.test.ts`, extended payout/dispatch. `make verify`.
- **Honest gaps**: live Odoo credit-note `action_post` + return-picking + payout posting NOT verified (no Docker, no sale journal/chart seed, Odoo-19 key 403 on accounting, no Shopify dev store); `reversed_entry_id`-on-create `assumed`; payouts scope + protected-data approval BLOCKED-HUMAN. No commit/push (req4).

## [2026-12-02] Fix "Unexpected Server Error / Objects are not valid as a React child"

- **Root cause:** React version split. `react-router@7.18.2` + `@shopify/shopify-app-react-router@4.0.5` + `@shopify/app-bridge-react@4.3.1` resolve **React 19.3.1** (elements `$$typeof: react.transitional.element`), while `app` pinned **React 18.3.1** (`react`/`react-dom`, `$$typeof: react.element`). Elements created by one React copy were rendered by `react-dom` from another → `Objects are not valid as a React child (found: object with keys {$$typeof, type, key, ...})` → React Router `Unexpected Server Error`.
- **modified `app/package.json`** — `react`/`react-dom` `^18.3.1`→`^19.3.1`; `@types/react`→`^19.3.0`, `@types/react-dom`→`^19.3.0`; `vite` `^6.3.6`→`^7.3.8` (match `@react-router/dev@7.18.2`, removes dual Vite 6/7). No app source change.
- **Verified:** `npm ls react react-dom vite` single copy React `19.3.1` / Vite `7.3.8`; `npm run build --workspace=app`; SSR `GET /` → **HTTP 200** (no React-child error; was HTTP 500); **`make verify` PASS** (lint + typecheck + 137 unit + 6 integration).
- **Note (pre-existing, not this bug, not in `make verify`):** `npm run typecheck --workspace=app` still reports `@shopify/polaris-types` gaps on `s-app-nav`, `s-data-table`, `s-select[options]`; app build + `make verify` + runtime unaffected. `npm audit` reports transitive advisories (not run `npm audit fix`).
- **No commit/push** (owner requirement 4).

## [2026-12-02] Phases 2–7 same-branch delivery (D-023)

- **Stayed on** `phase/1-skeleton` (no branch switch; D-023).
- **Phase 2:** re-verified Docker Odoo 16–19 partner create/read/delete (`make check-odoo-crud`); added `app/routes/app.connection.tsx` (test/save + encrypted `apiKeyEnc` + diagnostics).
- **Phase 6:** `handlers/refunds.ts`, `handlers/payouts.ts`, `currency.ts` + tests; GraphQL payouts query validated (2026-10).
- **Phase 7:** metafields/metaobjects/B2B/lots/CRM handlers; `shopify-client/plans.ts` `requiresPlus`; GraphQL + Polaris connection UI validated via shopify-dev MCP.
- **Added** `docs/PHASE_REPORT_6.md`, `docs/PHASE_REPORT_7.md`; updated `PHASE_REPORT_2.md`, `ERROR_CODES.md` (`E_MAPPING_CURRENCY`, `E_MAPPING_JOURNAL`).
- **Verify:** `make verify` — lint 0 errors, typecheck, **115** unit + **6** integration PASS. No commit (req4).

## [2026-12-02] Phase 3 sync engine core (schema, queue, JobRunner)

- **Added** Prisma models `SyncJob`, `EntityLink`, `SyncLog` (+ enums); migration `20261202160000_phase3_sync_core` (includes `OdooConnection` expand).
- **Added** `packages/queue` — in-memory + optional Redis (`REDIS_URL`) queue (`enqueue`/`dequeue`/`ack`/`nack`, backoff, dead-letter, per-`shopId` serialization); Vitest coverage.
- **Added** `packages/sync` — `SyncError`, `JobRunner` (dry-run write-spy), `AuditRunner` (read-only audit); idempotent skip via `EntityLink` hashes; unit tests.
- **Added** `docs/PHASE_REPORT_3.md` (brief status).

## [2026-12-02] Fix app/.env empty DATABASE_URL for shopify app dev

- **Root cause:** `shopify app dev` runs Prisma from `app/`; `app/.env` had `DATABASE_URL=` empty while root `.env` had the real URL (`localhost:5433`).
- **Fixed:** synced `DATABASE_URL` (+ `REDIS_URL`) into `app/.env`. Nested `bash -lc` in `shopify.web.toml` broke under Shopify CLI quoting — reverted to plain `prisma generate` / `migrate deploy` (Prisma reads `app/.env`).

## [2026-12-02] Phase 1 React Router shell + webhook routes

- **Merged** official `shopify app init --template reactRouter` shell into `app/` (`root`/`entry`/`vite`/`auth`/`app` layout).
- **Added** webhook routes: `webhooks.app.uninstalled`, `webhooks.app.scopes_update`, `webhooks.compliance`; restored relative subscriptions in `shopify.app.toml`.
- **Modified** `shopify.server.ts` — `ApiVersion.October26`, Prisma `Session` storage; Prisma migration `20261202150000_phase1_session`.
- **Added** `webhook-http.ts` + tests (HMAC → 401/200); ESLint tenant `prisma.findMany|deleteMany|updateMany` ban.
- **Updated** `docs/PHASE_REPORT_1.md`. `make verify` = 55 unit + 6 integration PASS. GraphQL + Polaris app-home validated via shopify-dev.

## [2026-12-02] Fix Odoo bootstrap/seed (db_host + API keys + tax/product)

- **Modified `scripts/odoo/_compose.sh`** — `odoo_shell` passes `--db_host/--db_user/--db_password` (exec bypasses image entrypoint).
- **Modified `scripts/odoo/bootstrap_api_key.py`** — `_generate` for 16–19; `expiration_date` on 18+; `group_ids` on 19.
- **Modified `seeds/odoo/seed.py`** — tax `country_id`; Odoo 18+ `is_storable` product type.
- **Verified** `make check-odoo` path: all four versions `ok:true` (16–18 jsonrpc, 19 json2).

## [2026-12-02] Port 5433 for app-db + unique app handle

- **Modified `docker-compose.yml`** — `app-db` host port `5432` → `5433` (conflict with `performance-app-db`).
- **Modified `.env` / `.env.example`** — `DATABASE_URL` localhost port → `5433` (same user/db; no secret change).
- **Modified `app/shopify.app.toml`** — `handle` `odoo-connector` → `bv-odoo-connector` (CLI: App handle must be unique).

## [2026-12-02] App-preview localhost webhooks + make demo-env without newgrp

- **Modified `app/shopify.app.toml`** — removed webhook subscriptions (D-019); `application_url` → default-app-home until React Router tunnel exists (localhost webhook URIs still rejected even with relative paths).
- **Modified `Makefile`** — `demo-env` auto-reexec via `sg docker` when group membership exists but session lacks it (`docker compose version` alone does not prove daemon access).
- **Added `docs/DECISIONS.md` D-019, D-020.**

## [2026-12-02] Unblock `shopify app dev` + Docker Compose V2

- **Modified `app/shopify.app.toml`** — topic `app_scopes_update` → `app/scopes_update`; split app webhook URIs to relative paths; set `automatically_update_urls_on_dev = true` (localhost absolute webhook URIs rejected by app preview).
- **Modified `packages/sync/src/webhook-manager.ts`** — `APP_TOPICS` slash-form aligned with TOML/enum.
- **Modified `Makefile` + `scripts/odoo/{demo-env,bootstrap,seed,counts}.sh`** — prefer `docker compose` V2; gate on `docker info` (legacy compose 1.29 `http+docker` crash).
- **Added `scripts/odoo/_compose.sh`** — shared Compose resolver.
- **Installed** user-local `~/.docker/cli-plugins/docker-compose` v2.32.4 (no sudo).
- **Modified `docs/BLOCKERS.md`, `docs/VERIFIED_FACTS.md`** — record root causes + owner re-run commands.

## [2026-12-02] Fix app layout for shopify app dev + Phase 5 migration

- **Moved RR source into nested `app/app/`** (Shopify React Router expects package-root/`app/root.tsx`). Fixes `Could not find a root route module … app/root.tsx`.
- **Removed `client_secret` from `app/shopify.app.toml`** — unsupported TOML key; secret belongs only in `.env` as `SHOPIFY_API_SECRET` (already present).
- **Added + applied migration `20261202163000_phase5_ui_models`** (SyncSetting, mapping tables, AuditRun, EntityLink.shopifyId, SyncJob/SyncLog extras).

## [2026-12-02] Phase 5 — full admin UI (all §12 routes built)

- **Fixed `app/routes/_index/route.tsx`** — replaced Shopify CLI boilerplate with proper Odoo↔Shopify connector landing page (heading, feature list, login form unchanged).
- **Modified `app/routes/app.tsx`** — updated nav to include all 8 routes: Dashboard, Connection, Settings, Mappings, Records, Logs, Status, Audit.
- **Added `app/routes/app.status.tsx`** — `/app/status` shows Odoo connection health, queue depth, last-sync time + 24h error count per entity.
- **Added `app/routes/app.settings.tsx`** — `/app/settings` per-entity enable/direction/schedule form; writes to `SyncSetting` table.
- **Added `app/routes/app.logs.tsx`** — `/app/logs` paginated SyncLog table with entity/level filters; dead-letter retry panel (single + bulk re-queue).
- **Added `app/routes/app.mappings.tsx`** — `/app/mappings` tabbed: Tax / Payment / Shipping / Location mapping forms + tables.
- **Added `app/routes/app.records.tsx`** — `/app/records` EntityLink table per entity with status filter, manual sync-now and bulk-sync-all.
- **Added `app/routes/app.audit.tsx`** — `/app/audit` starts read-only audit run, shows findings per prior run.
- **Modified `prisma/schema.prisma`** — added `SyncSetting`, `TaxMapping`, `PaymentMapping`, `ShippingMapping`, `LocationMapping`, `AuditRun` models; extended `SyncJob` with `idempotencyKey`, `error`, `startedAt`, `finishedAt`; extended `EntityLink` with `shopifyId`, `status`; extended `SyncLog` with `entity`, `entityId`, `detail`. Regenerated Prisma client.
- **`make verify` — 115 unit + 6 integration, lint + typecheck PASS** ✅

## [2026-12-02] XML-RPC codec bug fix + live Odoo demo test script

- **Fixed `packages/odoo-client/src/xmlrpc-codec.ts` `splitValues()`** — the function used a lazy regex `<value[^>]*>[\s\S]*?<\/value>` which stopped at the FIRST `</value>` in an XML-RPC array response. Odoo `search_read` returns arrays of structs, and each struct contains nested `<value>` tags (for every field). The lazy regex matched the wrong (inner) closing tag, causing all field values to come back as `undefined`. Fixed by replacing the regex loop with a depth-aware walker that calls the existing `extractInner()` function. All 115 unit + 6 integration tests still pass.
- **Added `scripts/odoo-demo-live.ts`** — connects to `demo.odoo.com/start`, provisions a free temporary Odoo 20 demo DB (no Docker), runs live XML-RPC tests: version ✅, auth uid=2 ✅, 5 products with correct id/name/price ✅, 5 customers with correct id/name/email ✅, stock.quant ✅, sale.order ✅. Solves B-DOCKER blocker (§22.2). Cache in git-ignored `.env.odoo.demo`.
- **Modified `Makefile`** — added `demo-live` target.
- **Modified `.gitignore`** — added `.env.odoo.demo`.

## [2026-11-30] Plan review + §22 improvements added

- **Added `scripts/odoo-demo-live.ts`** — connects to `demo.odoo.com/start`, provisions a free temporary Odoo demo DB (no Docker), then runs live XML-RPC tests: version, auth, products, customers, stock.quant, sale.order. Solves B-DOCKER blocker (§22.2). Cache in git-ignored `.env.odoo.demo`.
- **Modified `Makefile`** — added `demo-live` target (`make demo-live`).
- **Modified `.gitignore`** — added `.env.odoo.demo` to exclusions.
- **Source from `Downloads/odoo-api-test/index.js`** — reused the `demo.odoo.com/start` provisioning approach; XML-RPC codec already existed in `packages/odoo-client/src/xmlrpc-codec.ts` so no code duplication.

## [2026-11-30] Plan review + §22 improvements added

- **Modified `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md`** — added §22 "Improvements and hardening" (20 sub-sections, lines 478–720). Covers: billing removal (22.1), Docker unblock (22.2), API version SOP (22.3), webhook re-registration (22.4), currency rate strategy (22.5), Odoo Enterprise gating (22.6), Shopify Plus gating (22.7), zero-downtime migrations (22.8), staged-upload retry (22.9), metafield namespace (22.10), Odoo record-locking (22.11), webhook exhaustion (22.12), App Bridge v4 auth (22.13), error-code catalog (22.14), App Store review timeline (22.15), feature flags (22.16), data residency (22.17), extended risks table (22.18), 10 method improvements M1–M10 (22.19), phase-done checklist (22.20). Plan grew from 471 → 720 lines.

## [2026-11-30] user requirements (cont.) + MCP rule + parallelism analysis

- **Req: always use MCPs; verify before output.** Created `.cursor/rules/always-use-mcps.mdc` (alwaysApply), `AGENTS.md`, appended `docs/PROJECT_INSTRUCTIONS.md` (-1). Shopify→`shopify-dev_*`+skill, **validate every GraphQL**; libraries→**context7**; Odoo→official docs+`fields_get`; `prisma_*`,`github_*`,`snyk_*`,`playwright_*`/`chrome-devtools_*`,`websearch`/`webfetch`,`filesystem_*`,`memory_*`,`task-master-ai_*`,`figma_*`,`sequential-thinking`. 
- **Answered phase-parallelism** (analysis; no code change) re §0.2 + §11 + req4 + **req1 no-billing (Phase-10 billing removed)**. 

## [2026-11-30] Phase 0 + user requirements 1–5

### User requirement incorporation
- **Req 1 free/no payment/careful scopes** → added `docs/SCOPES.md`, `docs/APP_REVIEW.md`; no billing; minimal verified scope set; recorded `docs/DECISIONS.md` D-011; corrected `read_collections` non-existence in `docs/VERIFIED_FACTS.md`.
- **Req 2 Odoo demo + show Shopify** → added `packages/sync/src/mapping.ts` (Odoo→Shopify mappers); `scripts/demo-odoo-shopify.ts`; `make demo`; `docs/DEMO_ODOO_SHOPIFY.md`; honest mock labeling (B-DOCKER + H1).
- **Req 3 public app / no scope rejection** → `docs/SCOPES.md`, `docs/APP_REVIEW.md`; scope verification.
- **Req 4 no commit/push/deploy/merge until asked** → enforced; recorded D-012.
- **Req 5 three docs** → added `docs/PROJECT_INSTRUCTIONS.md`, `docs/CHANGELOG.md` (this), `docs/PROJECT_FLOW.md`; recorded D-013.

### Phase 0 artifacts
- `git init`; remote `origin`=https://github.com/rishabhpatel-rp/Shopify-Odoo-Connector-RP.git; branch `phase/0-environment`. 
- `README.md` (overwritten + expanded). `Makefile` setup/dev/test/**verify**/lint/typecheck/**migrate**/migrate-deploy/**demo-env**/check-odoo/check-odoo-mock/**demo**/clean. `.gitignore`. `.env.example`, `.env.odoo.example`. 
- `package.json` root workspaces + scripts + devDeps (TS, Vitest, ESLint, Prettier, tsx, **prisma**, @prisma/client); `package-lock.json`. `tsconfig.json`, `tsconfig.base.json` (strict), `eslint.config.js` flat, `vitest.config.ts`, `vitest.integration.config.ts`. 
- `packages/core`, `packages/shopify-client`, `packages/odoo-client`, `packages/sync`, `packages/queue`, `packages/crypto`, `app` skeletons (§5.3). 
- `packages/shopify-client/src/api-version.ts` — **`SHOPIFY_API_VERSION="2026-10"`** + `SHOPIFY_GRAPHQL_PATH`. 
- `packages/odoo-client`: `types.ts`, `transport.ts`, **`json-rpc-transport.ts`**, **`json2-transport.ts`**, **`xml-rpc-transport.ts`**, `xmlrpc-codec.ts`, `http.ts`, `version.ts`, `detect.ts`, `redact.ts`, `index.ts`; **`OdooError` codes**. 
- `packages/sync/src/mapping.ts` + index. 
- `prisma/schema.prisma` skeleton `Shop` (`shopId`, rule 0.3). 
- `docker-compose.yml` §5.2 (app PG+Redis; **odoo16/17/18/19**+own PG; modules; demo; init+serve; volumes). `scripts/odoo/{bootstrap_api_key.py,bootstrap.sh,seed.sh,demo-env.sh,check-odoo.sh,counts.sh}`; `seeds/odoo/seed.py`. `scripts/odoo-searchread.ts`, `scripts/odoo-searchread.mock.ts`. 
- `.github/workflows/verify.yml`. `odoo_module/shopify_connector_bridge` placeholder (Phase 9). 
- `docs/{DECISIONS,VERIFIED_FACTS,BLOCKERS,PARITY_MATRIX}.md`, `docs/SCOPES.md`, `docs/APP_REVIEW.md`, `docs/DEMO_ODOO_SHOPIFY.md`, `docs/PROJECT_INSTRUCTIONS.md`, `docs/CHANGELOG.md`, `docs/PROJECT_FLOW.md`, `docs/PHASE_REPORT_0.md`. 

### Tests
- `packages/shopify-client/src/api-version.test.ts`; `packages/odoo-client/src/{version,xmlrpc-codec,redact}.test.ts`; `tests/integration/odoo-searchread.test.ts` + `tests/integration/mock-odoo.ts`. **18 tests; `make verify` green.**

### Verification (docs/VERIFIED_FACTS.md, 2026-11-30)
Shopify versioning `2026-10`, scopes, webhooks, topics, privacy, mutations, throttling, CLI template; Odoo 16–19, `/web/version`, JSON-2, JSON-RPC, XML-RPC, removal timeline, API keys, ORM, models, external-API plan; Docker images; reference app + competitors. 

### Git state
**Committed + pushed** `phase/0-environment` → `origin/phase/0-environment` (owner asked; req 4). README pre-existing (modified). **remote `main` unchanged; no merge; no deploy.** PR suggested by remote: `/pull/new/phase/0-environment`.

---
*(subsequent phases appended here; Phase 1+ not started pending 🛑 Phase-0 approval + req-4.)*

## Phase 2 (this session, `phase/1-skeleton`, uncommitted) — Odoo connectivity
- `packages/odoo-client/src/retry.ts` (+test): `classifyOdooError`,`isRetryable`,`withRetry`,`backoffMs`; exponential+jitter; **§22.11 lock/deadlock→E_ODOO_LOCK short-jitter ≤5**; wired into `JsonRpcTransport.call`,`Json2Transport.call`,`XmlRpcTransport.callRpc`.
- `packages/odoo-client/src/capabilities.ts` (+tests via suite): `hasEnterprise`,`requiresEnterprise`,`assertEnterprise`,`detectCapabilities`; `OdooCapabilities.enterprise/modules/multiCompany/warehouses/currencies/hosting`; `OdooHosting`.
- `packages/odoo-client/src/diagnostics.ts`: `diagnoseOdooError`→readable actionable `E_ODOO_*` (auth/wrong-db/blocked-plan/missing-module/rights/edition/lock/server/timeout...).
- `packages/odoo-client/src/secure-storage.ts` (+test): `encryptOdooCredentials`,`decryptOdooCredentials`,`rotateOdooApiKeyEnvelope`; AES-256-GCM envelope + rotation via `@shopify-odoo/crypto`; no plaintext key; nothing logged.
- `connect()` now full capability detection on auth success.
- **Fix:** `Json2Transport.create` `values`→**`vals_list`** (Odoo 19 JSON-2).
- `prisma/schema.prisma`: **`OdooConnection`** (`apiKeyEnc`,`shopId`,capabilities,adapter,edition,enterprise…,`@@unique(shopId,url,db)`,`@@index(shopId)`); `prisma generate`.
- `packages/odoo-client` dep `@shopify-odoo/crypto`.
- `scripts/odoo-crud-check.ts`: live **create/read/delete `res.partner` on Odoo16/17/18/19**; `docs/phase2-crud-evidence.json`. `make check-odoo` + `make verify` green (58+6).
- `scripts/odoo/bootstrap_api_key.py`: grant **base.group_system+base.group_erp_manager+base.group_partner_manager** (additive, `clear_caches()`); fixes local Odoo ACL (`_is_admin`,`ir.model.access` ormcache).
- `docs/PHASE_REPORT_2.md`.

## W0 (Track A MVP spine) — wire worker + webhook→JobRunner/handler registry (this session, uncommitted)
- `packages/queue/src/worker.ts`: `runWorker(queue,handler,{signal,idleMs,maxAttempts,onEvent})` (ack/nack→retry/backoff→dead-letter) + `drainQueue`. exported.
- `packages/sync/src/webhook-to-job.ts`: W7 `WEBHOOK_TOPIC_TO_ENTITY` (slash+enum), `SYNC_WEBHOOK_TOPICS`, `entityTypeForTopic`, `extractEntityId`, `webhookToJobBody` → **per-record `shopId:entity:id` serializationKey**. (+tests)
- `packages/sync/src/job-dispatch.ts`: `dispatchWebhookJob` (ctxFactory→registry.run; `!ok`→throw→nack) + `enqueueWebhookJob`. (+tests)
- `packages/sync/src/ports.ts`: `odooSyncPortFromTransport`, `shopifySyncPortFromAdmin`. (+tests)
- `app/app/routes/webhooks.sync.tsx` (W7): `authenticate.webhook` (HMAC) → `enqueueSyncWebhook`, 200 fast, unknown→200.
- `app/app/webhooks.runtime.server.ts`: real **`getSyncQueue` = `createJobQueue` (Redis if `REDIS_URL`, memory fallback)**; `enqueueSyncWebhook`; (was noop memory).
- `app/app/sync-runtime.server.ts`: `getHandlerRegistry` (all Phase4/5/6/7 handlers); **`buildHandlerContext` = decrypt `OdooConnection`→`connect`→odoo port + `unauthenticated.admin`→shopify port + `DEFAULT_SYNC_SETTINGS` + redacted log**; `drainSyncOnce`. 
- `scripts/worker.ts`: W0 live worker (`runWorker` + dispatch; `SIGINT/SIGTERM`). 
- `@shopify-odoo/sync` dep `@shopify-odoo/queue`; eslint ignore `app/.react-router/` (generated).
- **LIVE Redis verified** (`redis:7`, `connectRedisQueue` enqueue→dequeue→ack); **make verify 133+6 green**.

### Honest NOT-done (W0)
- **No live end-to-end sync**: handlers are offline skeletons (order applies `sale.order`+lines+confirm; **invoice = "stub"**; no live productSet/fulfillment/credit-note) + **webhook→handler-payload adaptation = W1–W6**; can't verify live Shopify (no app dev tunnel/OAuth; **BLOCKED-HUMAN**) nor live Prisma `WebhookEvent` dedupe (in-memory + Shopify-lib dedupe only). app.toml `[webhooks]` not restored (D-019 tunnel). **Not committing.**

## Wave 1 (W1/W2/W3/W7) — schema-correct LIVE mutations + payload adapters + W7 registration (this session, uncommitted)
- `packages/sync/operations.ts`: real **`productSet`**, **`customerCreate`/`customerUpdate`**, **`inventorySetQuantities` + `@idempotent`** + builders. **All 4 `shopify-dev_validate` VALID (2026-10)** + scopes. 
- **W1 products**: replaced hardcoded `productSet(title:"stub")` with real parameterized `productSet` (title/handle/status/vendor/type/productOptions/variants + update `id`; `synchronous`); **userErrors → throw**; shopify→odoo real `product.template`+`product.product`. (Was applied but stubbed; still partial: variant attributes→options + images NOT live.)
- **W2 customers**: replaced **string-interpolated `customerCreate(email:"…")` (injection!)** with parameterized `customerCreate`/`customerUpdate`, `customerInputFromView`, `userErrors→throw`; shopify→odoo `res.partner` create/write retained. (Not full two-way/address.)
- **W3 inventory**: **`INVENTORY_COMPARE_GUARD_FIELD` `compareQuantity`→`changeFromQuantity`**; real `inventorySetQuantities(name,reason,quantities[{inventoryItemId,locationId,quantity,changeFromQuantity}])` + `@idempotent(key)`; honest guard `E_MAPPING_LOCATION_MISSING`; shopify→odoo stock.quant retained. (**W3 location-map resolution NOT live.**)
- `packages/sync/webhook-to-payload.ts`: W1/W2/W3 raw-Shopify→handler payload adapters (product/customer/inventory; `shopify_to_odoo`; gid; status). **`dispatchWebhookJob` now `adaptWebhookPayload`.**
- **W7 live registration**: `app/shopify.app.toml` `[[webhooks.subscriptions]]` sync topics→`/webhooks/sync` (**`shopify app config validate` valid**; app-specific auto-maintained); `app/app/webhook-registration.server.ts` `syncWebhookSubscriptions` (`webhookSubscriptions`+`webhookSubscriptionCreate/Update/Delete`, **`uri`, topic slash↔enum**, **all GraphQL `shopify-dev_validate` VALID**; §22.4; NOTE `endpoint`→`uri`). 
- **make verify 137+6 green.**
- Honest NOT-done: not live end-to-end; variant attribute→option + **images** (W1), full **two-way + location/tax/shipping maps** (W3/Phase3), `customerUpdate` live, `/app/webhooks-sync` admin route (name collision w/ `/webhooks/sync`), `app_scopes_update`→syncWebhookSubscriptions wiring; **BLOCKED-HUMAN** app runtime. **Not committing.**

## W4 orders — sale.order→action_confirm→invoice→post→payment + order payload (this session, uncommitted)
- `OdooSyncPort.callMethod?` + `create(...,kwargs?)`; `odooSyncPortFromTransport` passthrough. 
- `packages/sync/handlers/orders.ts` W4 rewritten: **`saleOrderFromShopify` NOT `amount_total`, partner_id**; partner resolution (link→email→create); SKU→`product.product` (unmapped policy, **no fake shipping/tax placeholder lines in apply**); `action_confirm`; `createInvoice` **version-aware `action_create_invoices`→`_create_invoices`→`account.move`+`action_post`**; `registerPayment` `account.payment.register`+`action_create_payments` (bank `JournalMapping`, **`E_MAPPING_JOURNAL`**, context active_*); `writesApplied`. ORDER_* constants. **`ORDER_INVOICE_METHOD=_create_invoices`.**
- `webhook-to-payload.ts`: `orderPayloadFromWebhook`/`shopifyOrderViewFromWebhook` → `OrderSyncPayload` (`shopify_to_odoo`, `paid`, gid).
- `scripts/odoo-order-w4-check.ts` live W4. 
- `scripts/odoo/bootstrap_api_key.py` + `sales_team.group_sale_manager` + `account.group_account_manager`. 
- **make verify 137+6 green.**

### VERIFIED LIVE (Odoo16; methods introspected Odoo16-19 source + empirical; honest)
- `sale.order.action_confirm` **exists + works** (order→`sale`,`invoice_status→to invoice`). (Stock-routing `No rule has been found to replenish…` is Odoo config; **service product avoids**; NOT connector.)
- **`sale.order.action_create_invoices` does NOT exist on Odoo16/17/18/19** (user-named; verified `grep def action_create_invoices`=none).
- **`sale.order._create_invoices` exists** (`_create_invoices(grouped,final,date)`, returns account.move) **BUT remotely blocked: `Private methods cannot be called remotely`.** → implemented `account.move` out_invoice + `account.move.action_post` fallback + `_create_invoices` attempt + `action_create_invoices` attempt.
- `account.move.action_post`, `account.payment.register`(`amount`,`journal_id`,context active_*), `action_create_payments` exist. `account.payment.register` fields verified. **`account.group_account_manager` + `sales_team.group_sale_manager` needed.**
- **Full live invoice+payment NOT completed in my sandbox: seeded `make demo-env` Odoo has NO chart-of-accounts + NO bank journal + no income account** (`account.account`=0,`account.journal`=0; `account.chart.template.try_loading` didn't seed). Honest `E_ODOO_MODULE_MISSING`/`E_MAPPING_JOURNAL`. Connector logic + `action_confirm` verified; **invoice/payment need accounting-configured Odoo.**


## SYNCO_PARITY_EXECUTION_PLAN — WAVE A (+Wave B core) implemented (this session, uncommitted, `phase/1-skeleton`)
### Wave A (P0)
- **A1** `packages/sync/job-body.ts`: `SyncQueueJobBody`,`SyncJobSource`(reuse sync-types),`syncSerializationKey` `shopId:entityType:entityId`. `packages/sync/dispatch-sync-job.ts` `dispatchSyncJobBody` (source routing; webhook→`adaptWebhookPayload(entityType,raw,topic)`; manual/schedule→shaped payload; `!ok`→throw; `E_JOB_UNKNOWN_ENTITY`). `dispatchWebhookJob` refactored→calls it. exported. (+tests). 
- **A2** `app/app/persistence.server.ts` `enqueueSyncJob` (`recordSyncJobPending`+`getSyncQueue().enqueue`, source, payload, topic, webhookId, operation, idempotencyKey, serializationKey; `syncJobId`). `findEntityLink`. 
- **A3** `app/app/sync-runtime.server.ts` `dispatchSyncJobPersisted` (mark running→`dispatchSyncJobBody`→`finishSyncJob`+`appendSyncLog`+`upsertEntityLink`; rethrow nack; audit branch; `syncJobId` or `recordSyncJobPending`). **B1/B2 FIXED: removed `source!=='webhook'` filter** in `scripts/worker.ts` + `drainSyncOnce`. `dispatchWebhookJobPersisted` retained. 
- **A4** `app.records` sync_one/sync_all→`enqueueSyncJob` (was `syncJob.create/createMany`); `app.logs` retry→`enqueueSyncJob` (was DB-only); `app.audit`→`enqueueSyncJob` entityType `audit` (was DB-only); `app.imports` reads. 
### Wave B core (no duplicates)
- **B1** `OrderSyncPayload.operation`; `adaptWebhookPayload(entityType,raw,topic?)`; `orderPayloadFromWebhook` `ORDER_TOPIC_OPERATION` (orders/create→create, updated→update, paid→paid, cancelled→cancel, **orders/fulfilled→fulfill_note no-create**).
- **B2** order handler `client_order_ref` + `searchRead sale.order client_order_ref`; **never create when existing**; cancel→`action_cancel`; paid side-effects on reuse; `findEntityLink`. 
- **B3** `createInvoice` pre-search `account.move invoice_origin+move_type`; `registerPayment` skip if `payment_state paid/in_payment`.
### make verify 137→ +Wave A tests **139+6 green, 0 lint errors.**

### Honest NOT-done (Wave A exit / not live-verified)
- **No live e2e** (needs `DATABASE_URL`,`REDIS_URL`,`ENCRYPTION_MASTER_KEY`,`shopify app dev`+worker+Odoo + Prisma migrate); `make verify`+unit. **Audit** dispatch is a **stub** (`entityType==='audit'` marks done; `AuditRunner` read-only not wired); order `odoo_to_shopify` manual→nack honestly; `dispatchWebhookJobPersisted2` alias unused. **NOT committing.** PARITY_MATRIX §7 not claiming live evidence.

## WAVE C (this session, uncommitted) — C1/C2/C3 honest
- **C1** `webhook-to-payload.ts` `case "refund"` + `refundPayloadFromWebhook` (refund_line_items→lines, restock map, shipping_refund order_adjustments, currency, order/refund gid); fixture `packages/sync/fixtures/refunds-create.webhook.json`; **B7 fixed** (no longer expects `payload.lines` on raw); cancel→`action_cancel`. (+tests). NOTE: credit-note `account.move.line`/`account_id` + `reversed_entry_id` ordering + `stock.return.picking` need live accounting verify; no proprietary.
- **C2** `handlers/fulfillment.ts` **B8 removed fake `gid://shopify/FulfillmentOrder/0|1`** → `E_MAPPING_FULFILLMENT_ORDER_MISSING`; **C2.4 nested `userErrors`** (`data.fulfillmentCreate.userErrors`); `FULFILLMENT_CREATE` + `OrderFulfillmentOrders` **shopify-dev_validate VALID 2026-10**; `packages/sync/pollers/fulfillment.ts` (`stock.picking` done + write_date cursor + order/FO resolution + schedule enqueue); `scripts/pollers/fulfillment-poller.ts`; `make poll-fulfillment`. (NOT live; FO scopes not added.)
- **C3** `scripts/pollers/payout-poller.ts` `pollPayouts` (idempotent `alreadySynced`, dry_run); `make poll-payouts`; existing `payoutHandler` `journalBalanced`. (NOT live; **protected payouts scopes + approval** + accounting + `PayoutLink` + scheduler not wired.)
### make verify 139→ +Wave C **142+6 green, 0 lint errors.** Honest NOT-done: no live; scopes not added; C2.1 facts record pending; payout GraphQL not run (protected). NOT committing.

## WAVE D complete (this session, uncommitted) — make verify 42+6+1, 0 lint errors
- **D1** `ProductSyncPayload.operation`; `productPayloadFromWebhook(raw,topic)`; **apply shopify→odoo ONCE (N×N removed)**; upsert `product.template`+`product.product` match `default_code`/name; `write` vs create; **`products/delete`→archive `active=false`/unlink, never create**; `resolveTemplateId`; `productSet` retained + images. (+tests). 
- **D2** B11: `resolveOdooStockLocationId`(`ctx.mappings.location`+`stock.warehouse.lot_stock_id`); **quant domain `product_id`+`location_id`, single quant, never location-only/all-quants**; `resolveOdooProductId`; `E_MAPPING_*`. (+tests; `inventorySetQuantities` odoo→shopify retained). 
- **D3** `CustomerSyncPayload.operation`; `customerPayloadFromWebhook(raw,topic)`; `resolvePartnerId` link→email(`=ilike`)→phone→create; **`customers/delete`→archive `active=false`, never create**. (+tests). 
- Wave-D honest: not live; `ordoo...`; `type='product'` Odoo19 `is_storable` note; **not committing.**

## WAVE E (honest scope, uncommitted) — make verify 44+6+1, 0 lint errors
- **E2** `packages/sync/rules/engine.ts` `evaluateRule`/`evaluateRules`, `RuleCondition` and/or/not + ops, `RuleAction` (skip/sync/hold/warehouse/team/salesperson/fiscal/journal/add_tag), priority + skip-wins + disabled. (+tests). 
- **E3** `packages/sync/matching/score.ts` `scoreMatch` SKU1.0/barcode0.98/title-token, `rankCandidates` + autoLink threshold. (+tests). 
- lint fix `app.status` `pendingCount`→`_pendingCount`. 
- Honest NOT-done Wave E: E1 mappings completeness + `JournalMapping`/`PricelistMapping`/custom (app.mappings partial; `Tax/Payment/Shipping/LocationMapping` exist); E4 metafields/metaobjects enqueue + `$app` + **scopes**; E5 B2B `requiresPlus`(exists) + companies + **protected scopes**; E6 `ImportRun`+BulkOps; E7 `ConflictRecord`+app.conflicts resolve; E8 i18n; **not live; no Prisma migrate; not committing.**

## Batch 5 — Wave E advanced + Wave F UX (E4/E5/E6/E8 + F1–F5; make verify)
**E4 Metafields/metaobjects reachable (enqueue + validate GraphQL):** fixed `metafieldsSet` **`$app` namespace** bug (was missing; `APP_METAFIELD_NAMESPACE="$app"` now applied; explicit merchant namespace when mapped); `metaobjectUpsert` uses schema `fields` (not `values`); app-owned `$app` TOML `[product.metafields.app.*]` + `[metaobjects.app.odoo_sync_record]` in `app/shopify.app.toml` (`handle` reserved→`name`); scopes `read_metaobjects,write_metaobjects`; `metafield`+`metaobject` reachable; `packages/sync/metafield-jobs.ts` `buildMetafieldScheduleJob`/`buildMetaobjectScheduleJob`/`appOwnedSyncedAtValue`; **chaining on product sync** app-owned `$app.odoo_synced_at`; schedule reconcile `scripts/pollers/metafield-reconcile.ts` (`make reconcile-metafields`); **`shopify-dev_validate` metafieldsSet + metaobjectUpsert ✅**; tests.
**E5 B2B Plus-gated:** `b2bHandler` **upsert** `res.partner is_company` + **child location partners** (`parent_id`,`type=delivery`,address,`res.country` resolve; **not bare res.partner only**); **`requiresPlus(plan,"b2b_companies")`** `E_PLUS_REQUIRED`; `companies`+`locations` query **`shopify-dev_validate` ✅**; scopes `read_companies,write_companies`; `scripts/pollers/b2b-poller.ts` (`make sync-b2b`, reads shop.plan, `source=schedule`); **not** `companyCreate` (reads Shopify→Odoo); tests.
**E6 Historical import start/pause/resume:** reuse resumable `@shopify-odoo/sync` `processImport`; `PrismaImportStore` (`app/import-store.server.ts`, `ImportRun`); **`entityType="import"` worker** `runImportStep`; **Shopify Bulk Operations JSONL** `packages/sync/bulk-operations.ts` (`bulkOperationRunQuery`+`bulkOperations` **`shopify-dev_validate` ✅**, `parseBulkJsonl`, `jsonlFetchPageFactory`, per-entity bulk queries); `bulkJsonl`/`bulkJsonlUrl` + bulk-poll re-enqueue; cursor-paginated `shopifyFetchPage`; `applyImportItem` schedule upsert; **`/app/imports` start/pause/resume/cancel** → `enqueueSyncJob source=schedule`; **`read_all_orders` only >60d + Shopify approval; NOT added**; tests.
**E8 i18n en/es/de/fr:** `app/i18n.ts` `t()`+`resolveLocale`+`messageKeys`+`localeCatalogs`; `app/locales/{en,es,de,fr}.json` **93 identical keys**; Admin strings extracted + wired (nav/home/connection/imports/status/logs/records); `?locale`/`Accept-Language`/shopLocale→`en`; tests.
**F1 Home** `/app` setup checklist + health + EntityLink + recent errors + plan (already; verified). **F2 Connection** smoke counts `res.partner`/`product.template` + version/adapter/edition/enterprise + **map-taxes-if-missing** + i18n. **F3 Status/Logs/Records:** queue depth + `WorkerHeartbeat` + per-entity + `E_*`; logs filters + retry **and retry_all→`enqueueSyncJob`** (fixed); records badges + **deep links** + bulk `enqueueSyncJob`. **F4 Nav IA** grouped Setup/Sync/Advanced, **single-level** (Shopify can't nest), `rel="home"`, i18n. **F5 Browser MCP Admin setup path:** `docs/F5_BROWSER_MCP_ADMIN_SETUP.md`; `shopify app config validate` ✅; `shopify app dev` preview ✅; **Polaris `shopify-dev_validate` ✅**; **Playwright→Shopify login wall**; `docs/BLOCKERS.md` B-SHOPIFY-AUTH/B-DOCKER; `make verify`.
**Pre-existing type fixes to keep `tsc -b` green:** `refunds.ts` `OdooValue[][]` + cancel narrowing; `reports.test.ts` `['x']`; `refunds-partial-cancel.test.ts` typed mocks; `bridge/signed-push.ts` exactOptionalPropertyTypes; `index.ts` disambiguate `odooWriteDateSince`.
**CLI:** `make reconcile-metafields`, `make sync-b2b`. **Scopes:** `read_metaobjects,write_metaobjects`,`read_companies,write_companies`; `read_merchant_managed_*`(C2 auto); docs/SCOPES. **docs/VERIFIED_FACTS.md** Batch-5 (2026-12-03; shopify-dev 2026-10). **No commit/push.**

## Batch 1 — Live MVP proof (critical path; `make verify` green)
- **Fix:** `app/app/sync-runtime.server.ts` `dispatchSyncJobPersisted` `direction: body.direction ?? "bidirectional"`. **Fix:** `app/app/api-key-auth.server.ts` `../db.server`→`./db.server`. **Removed** `[metaobjects.app.odoo_sync_record]` (`handle` reserved; `shopify app dev` restart). `scripts/odoo/bootstrap-coa.ts` **new** idempotent Odoo CoA + bank journal + payment/suspense company accounts.
- **Lint baseline** (not regressions): `api.v1.health` `_args`; `fulfillment.test` `type vi`; `multi-tenant` `_b`; `batch2-live-smoke` `_modern`; `json2-transport.test` `vi.stubEnv` scoped + `unstubAllEnvs`.
- **Docs:** `docs/BATCH1_LIVE_MVP_PROOF.md`; `docs/PARITY_MATRIX.md` §7 Batch-1 + order rows; `docs/VERIFIED_FACTS.md`; `docs/BLOCKERS.md`. **Restored** `docs/SYNCO_PARITY_EXECUTION_PLAN.md` (`git restore`). **No commit/push.**

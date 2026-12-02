# CHANGELOG — one-by-one every change (what AI changed in git)

**Append-only.** Newest at top. **No commits/pushes yet** (user requirement 4; pending owner approval). Branch `phase/0-environment`. This file + `docs/PROJECT_FLOW.md`. 

Format: `### [date] [phase] summary` then bullets `added/modified/removed path — what`.

---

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


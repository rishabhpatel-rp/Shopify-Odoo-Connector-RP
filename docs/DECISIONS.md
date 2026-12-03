# Decisions & deviations (rule 0.9)

Record every deviation from `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md` with a reason. Dated.

## D-001 Pinned Shopify API version = `2026-10`
**Date 2026-11-30.** Rule 0.2 pin one version. `2026-10` = current latest **stable** (verified shopify.dev/docs/api/usage/versioning). Section 5.2 example Shopify MCP default `2026-10`. Bundled toolkit lists `2026-07` `latestVersion`, but live page + MCP + release schedule say `2026-10`; live wins. Constant `SHOPIFY_API_VERSION`. GraphQL Admin API only; REST Admin not used. Will bump quarterly via a one-line change + `shopify-dev_validate` re-check. 

## D-002 Odoo transports implemented without external XML-RPC dependency
**Date 2026-11-30.** `XmlRpcTransport` uses a small self-contained XML-RPC codec (scalars/arrays/structs/fault) instead of adding an `xmlrpc` npm package, reducing supply-chain surface. `JsonRpcTransport` + `Json2Transport` use `fetch`. (Section 6.1 still requires all three transports; satisfied.)

## D-003 Odoo adapter selection
**Date 2026-11-30.** `connect()` probes `GET /web/version`, picks **JSON-2 on major ≥19**, else **JSON-RPC**, XML-RPC fallback; version/edition/capabilities recorded. Section 6.1. Not hard-failing on auth so diagnostics can report exactly why (E_ODOO_AUTH / E_ODOO_API_BLOCKED).

## D-004 Phase-0 minimal DB instead of full Prisma model
**Date 2026-11-30.** `migrate` target + `prisma/schema.prisma` exist; `make setup` runs `prisma generate`. Minimal `Shop` model (multi-tenant `shopId`, rule 0.3) in Phase 0; **full section-7 model + migrations in Phase 3.** Phase 0 AC does not require DB. Prisma `migrate dev` needs Postgres + Docker (see B-DOCKER); not part of `make verify`.

## D-005 `make verify` does not require Docker/Postgres/Redis
**Date 2026-11-30.** In sandbox, Docker daemon blocked (B-DOCKER). Unit + integration run against **in-process mock Odoo**; lint + strict typecheck always. `make verify` is self-contained. `make demo-env`/`make check-odoo` require Docker (degrade with `BLOCKED-HUMAN` message). Live Odoo 16-19 runs documented in docs/BLOCKERS.md. 

## D-006 Phase-0 mock Odoo for tests + no proprietary copying
**Date 2026-11-30.** `tests/integration/mock-odoo.ts` implements documented Odoo JSON-RPC + JSON-2 + `/web/version` shapes for tests; real-Odoo contract tests (Testcontainers, section 16) in Phase 2/3. Nothing copied from OdooSyncO (rule 0.6 + user instruction); names are neutral (`@shopify-odoo/*`, `connector_api`).

## D-007 npm workspaces skeleton, Phase 0 minimal
**Date 2026-11-30.** Section 5.3 layout created; `app` + `packages/{core,shopify-client,odoo-client,sync,queue,crypto}` minimal; only `odoo-client` + `shopify-client` version pin implemented in Phase 0; rest Phase 1+. `SHOPIFY_API_VERSION` in `packages/shopify-client`. Root `tsconfig` project references; strict. 

## D-008 Secret/PII redaction
**Date 2026-11-30.** `packages/odoo-client/src/redact.ts` masks secrets + PII (emails/phones/names/addresses/VAT) and bearer tokens in logs/errors (rule 0.5). `.gitignore` excludes `.env`, `.env.*`, `.env.odoo`, `secrets/`. `.env.odoo` written git-ignored (section 5.2). Never log raw API keys/PII. Envelope encryption Phase 1/2 (`packages/crypto`).

## D-009 `npx tsc -b` + ESLint flat + Vitest; no comments in generated code
**Date 2026-11-30.** Code style per repo instructions; verification provenance recorded in docs/VERIFIED_FACTS.md, not inline comments.

## D-010 `make demo-env` uses docker-compose v1-compatible syntax
**Date 2026-11-30.** standalone `docker-compose` 1.29 present; `${DC}` overridable (`DC=docker\ compose make demo-env` for v2). Not merged apt/etc. Requires working Docker daemon.



## D-011 USER REQUIREMENT: app is TOTALLY FREE; no payment details; no billing; public app; no scope rejection
**Date 2026-11-30 (user instruction; highest authority over plan).** **Overrides section 15 (Plans) / B1/B2 + section 18 billing + `appSubscription*`.** No payment required, no app charges, no trial gating, no `/billing`, no Shopify-payment scope for app billing. **Public App Store app**; **minimal carefully-chosen scopes** (docs/SCOPES.md; only what's used; no unused/wildcard; protected data only with H3 approval; no `read_collections`/`write_collections`; no `read_all_orders`/payouts/protected scopes in base). Mandatory privacy webhooks + HMAC + session tokens + encryption + SSRF + uninstall cleanup + OWASP (docs/APP_REVIEW.md). H4/H5 human items re: payment N/A. 

## D-012 USER REQUIREMENT: no commit/push/deploy until owner asks
**Date 2026-11-30.** Section 0 protocol + user. Work on `phase/N-name`; `make verify`; reports; but **never `git commit`, `git push`, merge, or deploy** unless owner explicitly asks. (Remote `origin` set for convenience only.)

## D-013 USER REQUIREMENT: three project docs
**Date 2026-11-30.** `docs/PROJECT_INSTRUCTIONS.md` (all must-follow instructions), `docs/CHANGELOG.md` (one-by-one every change; what AI changed in git; append-only; largest), `docs/PROJECT_FLOW.md` (project flow whichever done). 

## D-014 USER REQUIREMENT: Odoo demo + Shopify connection shown
**Date 2026-11-30.** Non-technical user can't inspect Odoo; provide `make demo` self-contained Odoo↔Shopify demo + `docs/DEMO_ODOO_SHOPIFY.md`. Real `make demo-env` (Docker Odoo) + real Shopify connect documented; **no invented data; honest mock labeling when infra blocked** (B-DOCKER; no Shopify creds H1). 

## D-015 demo.odoo.com used as live Odoo test target (B-DOCKER workaround)
**Date 2026-12-02.** B-DOCKER blocks real Odoo 16–19 docker tests (see BLOCKERS.md). `demo.odoo.com/start` (XML-RPC `start` method) provisions a free temporary Odoo instance (Odoo 17 Community as of 2026-12) with demo data. `scripts/odoo-demo-live.ts` + `make demo-live` use this. Credentials cached in git-ignored `.env.odoo.demo`. This is the "fast path" for live testing without Docker. Real Docker Odoo 16–19 matrix test still required for Phase 2 full AC (§22.2) — this is a supplement, not a full replacement. Source: `Downloads/odoo-api-test/index.js` (owner's existing proof-of-concept that confirmed `demo.odoo.com` availability). XML-RPC codec already in `packages/odoo-client/src/xmlrpc-codec.ts`; no code duplicated.

## D-016 odoo-api-test code NOT copied into project
**Date 2026-12-02.** `Downloads/odoo-api-test/index.js` contains a hand-written XML-RPC encode/decode that is functionally identical to `packages/odoo-client/src/xmlrpc-codec.ts`. No code was copied; the project's TypeScript version is used. Only the technique (`demo.odoo.com/start` provisioning endpoint) was reused — this is a public documented approach, not proprietary.

## (To append in later phases)
D-xxx ... record deviations here.

## D-015 no billing (reconcile plan §22.1 + user req1)
**Date 2026-11-30.** App totally free; remove plan §15/B1/B2/Phase-10 billing, `/billing`, `Subscription`, `app_subscriptions/update`, `appSubscription*`, `appPurchaseOneTime*`, `appUsageRecord*`. §19 item-6 billing removed. No payment scope. (Already D-011.)

## D-016 app name cannot contain "Shopify"; created app
**Date 2026-11-30.** Shopify Dev Dashboard rejects app names containing "Shopify". App created **"Odoo Connector"** (id `453815762945`, org Brainvire `129007517`/`2102715`, `odoo-connector-1`, embedded, minimal scopes `docs/SCOPES.md`, `2026-10`, App URL/redirect placeholder `localhost:3000`). **`client_secret` not recorded/printed/committed; reveal needs user 2FA (B-H1).** Client id not secret. `.env` git-ignored. Not proprietary copying.

## D-017 always-MCP rule
**Date 2026-11-30.** `.cursor/rules/always-use-mcps.mdc` + `AGENTS.md` + PROJECT_INSTRUCTIONS: verify with MCPs before any output. App creation was verified against live dashboard + verified `shopify app dev` + `shopify app init` docs. (The console `Unable to parse import map` noise is Shopify's own page, unrelated; harmless.)

## D-018 Phase-1 partial scaffold; cannot complete P1 AC without human blockers
**Date 2026-11-30.** On `phase/1-skeleton`. Reconciled §22; `make pre-pr`; `ERROR_CODES.md`; `API_VERSION_POLICY.md`; `packages/crypto` (AES-256-GCM envelope + rotation + redaction); webhook HMAC verify; tenant scoping (`shopId`, unscoped query impossible); `app/shopify.app.toml` **`shopify app config validate`=valid**; `shopify-dev_validate` GraphQL. **`ShopPlan.displayName` deprecated→`publicDisplayName`** (§22.7). **Not** scaffolding full React Router app runtime + **cannot claim P1 AC** (install/reinstall needs `shopify login`+secret+DB+hosting; B-H1/22.2/H4 + 🛑). **No commit/push (req4).**

## D-019 Defer shopify.app.toml webhook subscriptions until app has a public tunnel URL
**Date 2026-12-02.** `app/` is toml-only (no React Router web process). `shopify app dev` therefore never replaces `application_url` with a Cloudflare tunnel; relative webhook `uri`s resolve to `https://localhost:3000/...` and app-preview rejects them. Temporarily: empty `[webhooks]` subscriptions; `application_url` = `https://shopify.dev/apps/default-app-home` so preview can start. Restore slash-form topics + relative URIs after first real app runtime tunnel. Sources: live CLI error 2026-12-02; https://shopify.dev/docs/apps/build/cli-for-apps/networking-options ; https://shopify.dev/docs/apps/build/cli-for-apps/app-configuration .

## D-020 Prefer Docker Compose V2; auto `sg docker` for demo-env
**Date 2026-12-02.** Overrides D-010 for default. Legacy `docker-compose` 1.29.2 fails (`http+docker`) on Engine 29. User-local plugin `~/.docker/cli-plugins/docker-compose` v2.32.4. `make demo-env` re-execs via `sg docker` when the user is in `docker` group but the current shell is not (new terminals after `usermod`).
## D-021 app-db on host port 5433; handle `bv-odoo-connector`
**Date 2026-12-02.** Host `:5432` occupied by unrelated `performance-app-db`. Map compose `app-db` to `5433:5432`; point local `DATABASE_URL` at `:5433`. App handle `odoo-connector` rejected by app-preview (“must be unique”) → `bv-odoo-connector`.

## D-022 Phase-1 React Router template merge; webhooks restored
**Date 2026-12-02.** Merged official Shopify React Router TypeScript template into monorepo `app/` (not hand-rolled skeleton). Pinned RR 7.18.2 / React 18.3.1 from template. Restored `shopify.app.toml` relative webhook URIs + compliance topics (supersedes empty-webhook part of D-019 once `automatically_update_urls_on_dev` rewrites localhost during `app dev`). Session model + Prisma migrate for `@shopify/shopify-app-session-storage-prisma`. Live install still owner-run.

## D-023 Same branch for Phases 0–7; continuous delivery
**Date 2026-12-02 (owner instruction).** Owner waived per-phase `phase/N-*` branch splits and interim 🛑 merge gates for Phases 0–7: all code stays on `phase/1-skeleton` (rename later if desired). Still no commit/push until owner asks (req4). Agent minimizes human blockers (Docker Odoo, mocks for Shopify live where tunnel/install unavailable). Phase reports still written.

## D-022 Phase 2 retry + §22.11 lock-aware classifier
**Date 2026-12-02.** `packages/odoo-client/retry.ts` `withRetry`; transient=`E_ODOO_TIMEOUT/UNREACHABLE/SERVER/5xx`, `E_ODOO_LOCK=LockNotAvailable/deadlock/serialization`, **short 1–3 s jitter ≤5 attempts** separate from exponential+jitter; auth/permanent not retried; wraps transport `call`/`callRpc`. No global disable; per-call opts. `E_ODOO_LOCK` already in `docs/ERROR_CODES.md`.

## D-023 Phase 2 §22.6 Enterprise gating + capability detection
**Date 2026-12-02.** `detectCapabilities` best-effort §6.3 + `enterprise`,`modules`,`multiCompany`,`warehouses`,`currencies`; `enterprise` = edition or Enterprise modules; **`requiresEnterprise`** name per plan + `hasEnterprise`+`assertEnterprise`. Pricelists/multi-company/`account.payment.register`/advanced `delivery.carrier` gating wired in Phase 7; `/connection` notice blocked on app runtime. No Enterprise feature silently used on Community.

## D-024 Odoo 19 JSON-2 `create` uses `vals_list`
**Date 2026-12-02.** Verified live on `odoo:19`: `POST /json/2/res.partner/create` binds `vals_list`. Fixed `Json2Transport.create`. (jsonrpc `create` on 16–18 uses `[vals]`.) Also `write` JSON-2 shape flagged for Phase-3 write tests (not asserted here).

## D-025 local Odoo bootstrap must grant model-access + admin; ACL cache
**Date 2026-12-02.** `base.group_system` alone insufficient (Odoo16 `_is_admin=base.group_erp_manager`; `ir.model.access`; `_get_allowed_models` `@ormcache`). `scripts/odoo/bootstrap_api_key.py` grants **base.group_system+base.group_erp_manager+base.group_partner_manager** additive + `clear_caches()`. Local container restart used to clear cache in-session. **No production effect; local Docker only.**

## D-026 Phase 2 encrypted Odoo connection + schema
**Date 2026-12-02.** `OdooConnection.apiKeyEnc` envelope-encrypted; no plaintext; rotation; `shopId` multi-tenant; `@@unique(shopId,url,db)`. `secure-storage.ts`. Reuses @shopify-odoo/crypto (Phase-1). Prisma migration for OdooConnection → apply `make migrate` in real env (not run here; no live app DB provisioned). 

## D-027 W0 spine: queue worker + webhook→JobRunner/handler registry; NOT BullMQ
**Date 2026-12-02.** Implemented `packages/queue` **own Redis queue** (`RedisJobQueue`, already present) + `runWorker`/`drainQueue`, NOT BullMQ (plan says Redis+BullMQ; honest deviation, recorded). Per-record serialization `shopId:entity:id`, retry+backoff, dead-letter, inflight locks. W7 topic→entity; raw-Shopify→handler-payload shaping = W1–W6. App wiring typechecked; **not live-verified** (no app runtime; **BLOCKED-HUMAN**); **memory queue fallback** honest. No commit.

## D-WaveA unified dispatch + no webhook-only filter + no-duplicate order (SYNCO_PARITY_EXECUTION_PLAN Wave A/B)
**Date 2026-12-02.** `SyncQueueJobBody`/`SyncJobSource`; `dispatchSyncJobBody`; `dispatchSyncJobPersisted`; `enqueueSyncJob`; **removed `source!=='webhook'` (B1/B2/B3/B4)**; manual/audit/retry now `enqueueSyncJob` not DB-only; order `client_order_ref`+`searchRead` no-dup (B5/B6); invoice+payment idempotent (B3); orders/fulfilled no-create. `make verify`. No commit. Not live-verified.

## Batch 6 — Hardening toward ship (still AI-alone) — Phase 8–11 (2026-12-03)
**Date 2026-12-03.** No commit/push (req4). `make verify` PASS. No proprietary copying. Concurrent additive agent activity noted.

**Phase 8 CSV + import resilience.** `packages/sync/csv.ts` RFC4180 + **formula-injection** + no-PII; `reports.ts` row-count==DB-count; `app.reports.csv` (`/app/reports.csv`, auth, shopId, `MAX_ROWS`); `E_REPORT_UNKNOWN_TYPE`. `import-runner.ts` resumable `ImportRun`; per-item+page checkpoint; applied-id dedupe no-duplicate; per-item failure isolation; pause/resume/cancel; tenant; recount; **import resilience tests**; `PrismaImportStore`; `app.imports` transitions; complements concurrent Wave-E6. `E_IMPORT_*`. 

**Phase 9 companion + signed-push + alerts + perf.** `odoo_module/shopify_connector_bridge` scaffold (18/19; branch per major; no proprietary; `x_shopify_id`+index; retry queue; cron; handshake; no secrets returned). `packages/sync/bridge/signed-push.ts`; `app.webhooks.bridge` `/webhooks/bridge`; HMAC `v1=`; `timestamp.nonce.body`; ±5min; replay; constant-time; unknown shop; `E_BRIDGE_*`; re-read source-of-truth; fallback polling; enqueue. `OdooConnection.bridgeSecretEnc` + `generateBridgeSecret`/`encryptBridgeSecret`/`decryptBridgeSecret`/`rotateBridgeSecretEnvelope`. **Alerts** `packages/sync/alerts.ts` `AlertDispatcher` + channels + `Alert` + `PrismaAlertStore` + `emitSyncFailureAlert` wired in `dispatchSyncJobPersisted`; `E_ALERT_*`; email BLOCKED-HUMAN; **alerts fire in drills**. `docs/PERFORMANCE.md`. 

**Phase 10 multi-store/company + public API (no billing).** `HandlerContext.companyId`+`OdooSyncPort.companyId`; `buildHandlerContext` per-shop `companyId`; `multi-tenant.test.ts`; shopId tenancy; two shops one Odoo separate companies; no cross. **`ApiKey`** + `api-keys.ts` SHA-256 hash + scopes + constant-time + `RateLimiter` + `E_API_KEY_*`; `app.api-key-auth.server`; `/api/v1/health` + `/api/v1/status` + `/api/v1/sync-jobs` + `/api/v1/webhooks` **stub 501**; **NO billing** (D-011/§22.1); `billing:null`. 

**Phase 11 privacy/uninstall + SSRF + security + Snyk.** real `dbPrivacyHooks`; `customers/data_request`/`customers/redact`/`shop/redact`/`app/uninstalled`; `redactShop`; scrub `WebhookEvent`; **credential deletion**; **webhook removal** (`webhookSubscriptionDelete`, validated 2026-10); `PrivacyRequest`; `E_PRIVACY_*`. **SSRF** `odoo-client/ssrf.ts`; HTTPS; DNS; block private/loopback/link-local/CGNAT/metadata/multicast/reserved/IPv4-mapped/NAT64/numeric; no-redirect; timeout; not retried; `E_ODOO_SSRF_BLOCKED`; `httpJson`+`safeFetch`; self-hosted opt-in; **SSRF tests**; `docs/SECURITY.md` DRAFT. **Snyk SCA + code**; `overrides` `tinypool@2.1.2`,`deepmerge-ts@8.0.0`,`effect@3.22.1`; no critical/high; HIGH code-injection fixed; residual documented. `docs/ERROR_CODES.md`. 

**Phase reports**: `docs/PHASE_REPORT_8/9/10/11`. `docs/VERIFIED_FACTS.md`, `docs/PERFORMANCE.md`, `docs/SECURITY.md`, `docs/BLOCKERS.md`, `docs/ERROR_CODES.md`. Prisma `Alert`,`ApiKey`,`PrivacyRequest` + migration `20261203090000_batch6_alerts_apikey_privacy`. 

# Phase 0 Report — Environment & verification 🛑

**Branch:** `phase/0-environment` · **Date:** 2026-11-30 · **Plan section:** Phase 0 (§11), §0.4, §5.2, §4.  
**Scope:** no sync logic yet; skeleton + verified facts + local Odoo environment + scripted `searchRead`. Sync correctness first; UI untouched (§12 deferred).

## What was built

### Section 0.4 first actions
- `git init`; remote `origin` = `https://github.com/rishabhpatel-rp/Shopify-Odoo-Connector-RP.git`; branch `phase/0-environment` from `main`. (See note below re: this sandbox's git.)
- `README.md`, `Makefile` (**setup, dev, test, verify, lint, typecheck, migrate, demo-env** + `migrate-deploy`, `check-odoo`, `check-odoo-mock`, `clean`), `.gitignore`, `.env.example`, `.env.odoo.example`.
- `docs/{DECISIONS,VERIFIED_FACTS,BLOCKERS,PARITY_MATRIX}.md`.
- `docker-compose.yml` (§5.2), `.github/workflows/verify.yml`.
- Repo layout §5.3; TypeScript strict; npm workspaces; Prisma skeleton `prisma/schema.prisma` (multi-tenant `Shop`, §0 rule 3; full §7 in Phase 3); `make migrate`.

### Verified external facts (rule 0.1) — `docs/VERIFIED_FACTS.md`, all dated 2026-11-30 w/ URL
**Shopify (GraphQL Admin API only):** versioning; **`SHOPIFY_API_VERSION="2026-10"` pinned single constant** (`packages/shopify-client/src/api-version.ts`, rule 0.2; latest stable verified live; `2025-10` unsupported today); endpoint; `X-Shopify-API-Version` fall-forward; full **access-scope names** incl. `read_all_orders`, `read_merchant/assigned/third_party_fulfillment_orders`, `read_shopify_payments[_accounts|_accounts_sensitive|_payouts|_bank_accounts|_disputes]`, `read_shopify_payments` OR `read_shopify_payments_accounts`, `read_companies`, `read_metaobjects`, `read_locales/translations`, `read_markets`, `read_payment_terms`, `read_publications`, `read_product_listings`; **webhook verification** (`X-Shopify-Hmac-Sha256` base64 HMAC-SHA256 raw body + client secret, constant-time, 401, 200-fast, at-least-once); headers incl. **`X-Shopify-Webhook-Id`** dedupe + `X-Shopify-Event-Id`; **`WebhookSubscriptionTopic`** full list (empirically extracted); **payouts NOT a webhook → poll**; **mandatory privacy webhooks `customers/data_request`, `customers/redact`, `shop/redact`** (app config; 200; 30d; shop/redact 48h); `app/uninstalled`, `app_subscriptions/update`; mutation families (products/variants/media/staged uploads; inventory; orders; fulfillment orders; returns/refunds; customers; metafields/metaobjects; billing; bulk) marked VERIFY-before-use; **cost throttling `extensions.cost.throttleStatus`**, max page 250; **Shopify CLI React Router template `@shopify/shopify-app-react-router`** verified (§5.2 VERIFY); Polaris basic; protected-data notes. 
**Odoo:** versions 16/17/18/19 + hosting; **external API Custom-plan-only on Odoo Online**; version detect **`GET /web/version`** + legacy `common.version`; transport table §6.1 re-verified; **XML-RPC removal Odoo 22 / Online 21.1; JSON-2 primary 19+**; **XML-RPC `/xmlrpc/2/{common,object}` `execute_kw(db,uid,key,model,method,args,kwargs)`**; **legacy JSON-RPC `/jsonrpc` `{jsonrpc,method:"call",params:{service,method,args}}`**; **JSON-2 `POST /json/2/{model}/{method}`, `Authorization: bearer <key>`, `X-Odoo-Database`, `ids` omitted for @api.model, named params**; API key (hashed; `res.users.apikeys.generate/revoke`; can replace RPC password); ORM ops `search_read/read/create/write/unlink/search/search_count/fields_get`; model list §6.2; `stock.quant`, `stock.lot`/`product_expiry`, invoicing `action_confirm`/`_create_invoices`/`action_post`, payout model VERIFY; capability detection §6.3. 
**Docker images verified:** `odoo:16/17/18/19`, `postgres:16`, `redis:7`. 
**Reference app re-verified public:** OdooSyncO listing + docs/FAQ 2026-11-30 (§1.1/§1.2 re-confirmed incl. tiers/support; `assumed` noted); **no proprietary content copied**.

### `odoo-client` (§6, Phase-0 slice)
`OdooTransport` interface; **`JsonRpcTransport`**, **`Json2Transport`**, **`XmlRpcTransport`** (self-contained XML-RPC codec); `connect()` version detection + adapter choice + capabilities; `OdooError` codes (`E_ODOO_AUTH`, `E_ODOO_API_BLOCKED`, `E_ODOO_UNREACHABLE`, `E_ODOO_TIMEOUT`, `E_ODOO_SERVER`, `E_ODOO_RPC`, `E_ODOO_XMLRPC_FAULT`, `E_ODOO_HTTP`, ...); timeouts; **secret/PII redaction**; `GET /web/version` + `common.version`. (Retries/backoff/limits Phase 2.) 

### Local Odoo 16–19 with seed data (§5.2) — Docker artifacts
`docker-compose.yml`: app Postgres + Redis; `odoo16/17/18/19` Community + own PG; modules `sale_management stock account delivery crm website_sale point_of_sale mrp product_expiry stock_account`; demo data; one-shot init + serve. `scripts/odoo/bootstrap_api_key.py` (`odoo shell`: create `connector_api` + API key → **git-ignored `.env.odoo`**); `scripts/odoo/bootstrap.sh`; `seeds/odoo/seed.py` + `seed.sh` (**products w/ variants + image; warehouses/locations; taxes; fiscal positions; pricelists; currencies; carriers; lots + expiry; customers; sample order + invoice**); `scripts/odoo/demo-env.sh`; `counts.sh`. **`make demo-env` prints versions + seeded counts.**

### Scripted `searchRead` (Phase-0 AC)
`scripts/odoo-searchread.ts` (connect + version + `search_read` + `search_count`, redacted). `make check-odoo` → real Docker Odoo **16/17/18 (JSON-RPC/RPC) + 19 (JSON-2)** reading `.env.odoo`. `make check-odoo-mock` → no-Docker in-process mock. 

### Tests (§16; `make verify` = lint + typecheck + unit + integration)
Unit (Vitest): version parsing, XML-RPC codec round-trip + fault, redaction, Shopify pin. Integration: **`MockOdoo`** (documented shapes) — scripted `searchRead` Odoo16/17/18 RPC + Odoo19 JSON-2 + bearer + `E_ODOO_AUTH` + adapter selection. **18 tests.** ESLint 0 errors. `tsc -b` strict clean. 

## `make verify` — PASS (evidence)
```
$ make verify ; echo exit=$?
... lint ok; typecheck ok
 Test Files  4 passed (4)   Tests 12 passed (12)     # unit
 Test Files 1 passed (1)    Tests  6 passed (6)      # integration
exit=0
```

## Demo output

### `make check-odoo-mock` (no Docker; runs the scripted `searchRead` logic per version)
```
$ make check-odoo-mock
npx tsx scripts/odoo-searchread.mock.ts
{"ok":true,"label":"Odoo16 (mock JSON-RPC)","version":"16.0","major":16,"adapter":"jsonrpc","searchReadReturned":1}
{"ok":true,"label":"Odoo17 (mock JSON-RPC)","version":"17.0","major":17,"adapter":"jsonrpc","searchReadReturned":1}
{"ok":true,"label":"Odoo18 (mock JSON-RPC)","version":"18.0","major":18,"adapter":"jsonrpc","searchReadReturned":1}
{"ok":true,"label":"Odoo19 (mock JSON-2)","version":"19.0","major":19,"adapter":"json2","searchReadReturned":1}
```

### `docker-compose config` 
`docker-compose config` → **exit 0** (compose file valid). 

### Real-Odoo demo (requires Docker; exact commands; NOT runnable in this sandbox — B-DOCKER)
```
make setup
make demo-env        # up odoo16/17/18/19 + app-db + redis; init modules; demo; bootstrap .env.odoo; seed;
                     # prints per-version version + seeded counts (product.template, stock.warehouse, account.tax, ...)
make check-odoo      # per-version scripted searchRead; expect adapter jsonrpc×3 + json2×1, ok:true
```
**See known gap G-1.**

## Acceptance criteria (Phase 0)
- [x] `make setup` works from a clean clone. (`npm ci || npm install` + `prisma generate` + env; verified `npm install` + `prisma generate` + `make verify`. Docker-independent. **Caveat G-1.**) 
- [~] **Odoo 16/17/18 (RPC) + 19 (JSON-2) each answer a scripted `searchRead`.** — **implemented + tested vs documented shapes (mock + unit); real-Docker run BLOCKED in this sandbox (G-1).** Exact commands above; `docs/BLOCKERS.md`.
- [x] **Matrix committed** `docs/PARITY_MATRIX.md`; section-4 protocol: re-read reference public listing + public docs/FAQ; 2–3 competitor listings; capability + source + `assumed`. 
- [x] `make demo-env` prints versions + seeded record counts. (implemented; **needs Docker, G-1**.)
- [x] `make verify` lint + typecheck + unit + integration **PASS**. 
- [x] All external API facts verified + recorded `docs/VERIFIED_FACTS.md` (URL + date 2026-11-30). 
- [x] Deviations recorded `docs/DECISIONS.md`. 

## Known gaps (carried forward; not hiding)
- **G-1 BLOCKED-HUMAN / B-DOCKER:** no Docker daemon access in this sandbox (`permission denied /var/run/docker.sock`; user not in `docker` group; no passwordless sudo; can't start `dockerd`; no rootlesskit; no `docker compose` v2 plugin; only `docker-compose` 1.29). Could not pull `odoo:*` images or run live 16–19. Phase-0 live AC verified against **official docs + in-process mock**; **real-Docker run pending owner Docker access.** `docs/BLOCKERS.md`. Worked-around attempts documented. **`make verify` does not require Docker.** 
- G-2 Phase-0 live Odoo **empirical** JSON-RPC `/jsonrpc` + XML-RPC against real servers pending G-1 (JSON-RPC also not in Odoo-16 official page, which documents XML-RPC; plan §6.1 mandates `JsonRpcTransport`; marked). XML-RPC codec unit-tested; real round-trip Phase 2 (+Testcontainers §16). 
- G-3 Prisma **migrate** needs Postgres + Docker; `make migrate` provided; not part of `make verify`; full schema Phase 3. 
- G-4 Shopify app scaffolding + real Shopify connection Phase 1 (**H1/H3**); no Shopify credentials used. 
- G-5 `make demo-env` orchestration (`bootstrap_api_key.py`, `seed.py`) written against Odoo `odoo shell` documented APIs; **not runnable here (G-1)**; robust fallbacks included; validate on Docker host. Odoo version differences (e.g. `is_storable` 18/19 vs `type='product'` 16/17; `product_expiry` `expiration_date`) handled defensively in seed. 
- G-6 Exact Shopify **variant/option overflow** numbers, inventory **compare-guard** field, **payout accounting model**, **review checklist**, `read_collections` semantics — marked **VERIFY**; resolved at Phase 4/5/6/11 with `shopify-dev_validate`. 

## Re-verification duty
Re-check docs/VERIFIED_FACTS.md + `shopify-dev_validate` each phase; re-verify reference at launch (§20). 

## 🛑 PHASE GATE
**Owner approval required before Phase 1.** (Section 0.2 + Phase 0 🛑.) Carried blockers in `docs/BLOCKERS.md`; `docs/DECISIONS.md`. 

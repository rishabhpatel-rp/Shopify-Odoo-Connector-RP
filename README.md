# Shopify ↔ Odoo Connector

Production-grade, **multi-tenant**, public Shopify App Store app synchronizing **Shopify ↔ Odoo** in both directions.  
Plan: `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md`. Follow **section 0**. **Sync correctness first; minimal admin UI (section 12); no design work.**

## What this is
- **Shopify GraphQL Admin API only**; one pinned version `SHOPIFY_API_VERSION = "2026-10"` (`packages/shopify-client/src/api-version.ts`, verified 2026-11-30). Section 0 rule 2.
- **Odoo 16 / 17 / 18 / 19**; `OdooTransport` = **`Json2Transport`** (Odoo 19+ primary) + **`JsonRpcTransport`** + **`XmlRpcTransport`** (legacy RPC, deprecated 19+); version detection; capability diagnostics; retries/backoff/jitter; per-tenant limits; **no required Odoo module** (optional companion Phase 9). Section 6. `packages/odoo-client`.
- **Multi-tenant from day one:** every tenant row `shopId`; unscoped queries impossible (lint rule Phase 1); encrypted secrets; never log secrets/PII. Sections 0/14. 
- **Idempotent + retry-safe everywhere;** event→job→handler `shopId:entity:id:version`; loop prevention (content hash + `lastWrittenBy`); conflicts; dry-run; read-only audit; dead-letter; reconciliation. Section 9. (Phases 3+.)
- **Independent implementation.** Functionality parity with OdooSyncO (section 1/3 + `docs/PARITY_MATRIX.md`); **no proprietary code/text/branding/assets copied**; no private endpoints. Section 0 rule 6.
- **Stack (section 5.2):** TypeScript strict · Node LTS · Shopify CLI + `@shopify/shopify-app-react-router` · Polaris basic · App Bridge · PostgreSQL + Prisma · Redis + BullMQ · Zod · Vitest · Testcontainers · Playwright (smoke) · pino/OpenTelemetry/Sentry · GitHub Actions. **Phase 1+ implements app.** 
- **Repo layout (section 5.3):** `app/ packages/{core,shopify-client,odoo-client,sync,queue,crypto} odoo_module/shopify_connector_bridge prisma docs tests scripts .github docker-compose.yml Makefile`.

## Phases
Section 11. **One phase per git branch `phase/N-name`; `make verify`; `docs/PHASE_REPORT_N.md`; run demo; merge only when AC pass; 🛑 stop for owner approval.** 
**Phase 0** environment + verification ✅ (branch `phase/0-environment`; see `docs/PHASE_REPORT_0.md`).

## Make targets (section 0.4)
```
make setup        # npm ci + prisma generate + env (clean clone ready; Docker optional for Odoo)
make dev          # local infra + app (Docker)
make test         # unit + integration
make verify       # lint + typecheck + unit + integration   <== required gate
make lint  make typecheck  make migrate  make demo-env
```
- `make verify` self-contained (no Docker required; integration vs in-process mock Odoo). 
- `make demo-env` (**requires Docker + docker-compose**; `BLOCKED-HUMAN` otherwise): up **Odoo 16/17/18/19** + app Postgres + Redis; init modules; **demo data**; bootstrap API key → **git-ignored `.env.odoo`**; **seed**; print **versions + seeded counts**. Section 5.2. 
- `make check-odoo` scripted **`searchRead`** per version (16/17/18 RPC, 19 JSON-2). `make check-odoo-mock` no-Docker variant. 
- `make migrate` Prisma. `make clean`.

## Local Odoo (section 5.2) — `docker-compose.yml`
`app-db`, `redis`, `odoo16/17/18/19` (+ own PG; modules `sale_management stock account delivery crm website_sale point_of_sale mrp product_expiry stock_account`; demo). Image tags verified. `scripts/odoo/bootstrap_api_key.py`; `seeds/odoo/seed.py`. **Requires Docker daemon access.** See `docs/BLOCKERS.md` (B-DOCKER). 

## Docs
`docs/{DECISIONS,VERIFIED_FACTS,BLOCKERS,PARITY_MATRIX}.md`, `docs/PHASE_REPORT_N.md`, `docs/ARCHITECTURE.md`, `ODOO_SETUP.md`, `MAPPING_GUIDE.md`, `API.md`, `RUNBOOK.md`, `SECURITY.md`, `PERFORMANCE.md`, error catalog (later phases). External facts: `docs/VERIFIED_FACTS.md` w/ URL + date. Deviations: `docs/DECISIONS.md`. 

## Quick start
```
make setup
make verify
make check-odoo-mock            # no Docker
# Docker env:  make demo-env && make check-odoo
```

## Security
Minimal incremental scopes; session tokens; HMAC raw-body (constant-time); mandatory privacy webhooks; envelope-encrypted secrets + rotation; no PII/secrets logged; SSRF protection; rate limits; tenant isolation. Section 14/11. `.env`, `.env.odoo`, `secrets/` git-ignored.

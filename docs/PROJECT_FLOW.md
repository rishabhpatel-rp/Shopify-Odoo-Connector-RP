# PROJECT FLOW — what has been done (whichever done)

Snapshot 2026-11-30. Plan `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md`. Branch `phase/0-environment`. **No commit/push (req 4).**

## Overall pipeline (target architecture §5.1; built incrementally)
```
Shopify (embedded minimal admin §12 · webhooks · GraphQL Admin 2026-10)
   ↕
APP BACKEND (modular monolith, multi-tenant, shopId) + workers
  Web/API (React Router) · webhook receiver (verify HMAC→dedupe→200→enqueue)
  Shopify adapter (GraphQL, bulk ops) · Odoo adapter (JSON-2/JSON-RPC/XML-RPC)
  Sync engine (mapping · validation · dedupe · conflicts · rules · dry-run · audit)
  PostgreSQL(Prisma) · Redis+BullMQ · envelope encryption (KMS) · pino/OTel/Sentry
   ↕
Odoo 16/17/18/19 (per merchant)  [optional companion module Phase 9]
```

## Phase protocol (every phase)
branch `phase/N-name` → implement+test → `make verify` → `docs/PHASE_REPORT_N.md` + demo output → merge only AC → **🛑 wait owner** → **no commit/push unless asked (req 4).**

## DONE so far
### Phase 0 (🛑 pending approval) — environment + verification
- 0.4 scaffolding + §5.2 + §5.3; strict TS; `make verify`. 
- External API verification → `docs/VERIFIED_FACTS.md`. Pinned `SHOPIFY_API_VERSION=2026-10`. 
- `odoo-client` 3 transports + version/adapter detect + capabilities + redaction. 
- Odoo 16–19 Docker + modules + demo + bootstrap + **seed** + `make demo-env`. 
- Scripted `searchRead` (`make check-odoo` / `-mock`). 
- `make verify` **green** (18 tests). 
- `docs/PARITY_MATRIX.md` (reference re-read + competitors + `assumed`). 
- **Req1** free/no-payment + careful scopes (`SCOPES.md`,`APP_REVIEW.md`). **Req2** `make demo` + `DEMO_ODOO_SHOPIFY.md`. **Req3** public/no-scope-rejection. **Req4** no commit/push. **Req5** PROJECT_INSTRUCTIONS + CHANGELOG + PROJECT_FLOW. 
- `docs/PHASE_REPORT_0.md`. 

### Known blockers (`docs/BLOCKERS.md`)
**B-DOCKER** (no Docker daemon here; real Odoo16-19 run + `make demo-env` pending Docker host), H1 Shopify Partner/store, H3 protected data, H4 hosting, H5 listing, H6 approval. **No payment needed (req1).**

## NOT done (later phases, §11; gated)
- **P1** app scaffold + session auth + scopes(§docs/SCOPES) + webhook receiver + privacy stubs + encryption + tenant isolation + lint rule. 
- **P2** full odoo-client hardening + diagnostics + encrypted rotation. 
- **P3** queue/BullMQ + idempotency + retry + dead-letter + serialization + throttles + settings/mapping/link + rules + dry-run + conflicts + sync log + retry + **read-only audit**. 
- **P4** products/variants/images + matching + collections + bulk + schedules. 
- **P5** inventory + customers + orders + fulfillment MVP + tax/discount/shipping/location mappings + order rules + historical + first-run. 
- **P6** refunds/cancellations + payouts + multi-currency + writeback + audit trail. 
- **P7** metafields/metaobjects + lots/expiry + bundles + publishing + translations + draft + POS + gift/tips + B2B + segments + pricelist↔market + CRM. 
- **P8** AI/JSON rule builder + schedules + batch + resumable imports + CSV + i18n(en/es/de/fr). 
- **P9** companion Odoo module + signed push + polling fallback + alerts + perf. 
- **P10** multi-store/multi-company + public API + outgoing webhooks + retention (**no billing; app free req1**). 
- **P11** full privacy webhooks + uninstall + OWASP + SSRF + secrets + review checklist + listing. 
- **P12** soak + beta + runbook + backup + submission. 

## Per-phase detail
`docs/PHASE_REPORT_0.md`, `docs/CHANGELOG.md`, `docs/DECISIONS.md`. 

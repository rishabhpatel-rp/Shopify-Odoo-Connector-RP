# PROJECT INSTRUCTIONS — everything that must be followed

Single source of "what this project is + rules". Product plan: `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md`. **If anything conflicts, this file + the plan + explicit user instruction win; record deviations in `docs/DECISIONS.md`.** Dated 2026-11-30.

## -1. ALWAYS verify with MCPs/tools before ANY output; use MCPs wherever needed; never guess external API
**Rule (user).** Before sending ANY output, **check facts with available MCPs/tools**. Use MCPs wherever applicable; never rely on training memory; never guess an external API. Record external facts `docs/VERIFIED_FACTS.md` (URL+date). Say what you checked vs inferred; `assumed` honest. Full: `.cursor/rules/always-use-mcps.mdc` + `AGENTS.md`. 
- **Shopify:** `shopify-dev_learn_shopify_api` FIRST → `shopify-dev_search_docs_chunks` → **`shopify-dev_validate` every GraphQL + component + `validate_theme`** → `shopify-dev_feedback` once; `shopify` skill. 
- **Libraries/frameworks:** **context7** `resolve-library-id` → `query-docs`. 
- **Odoo:** official docs + `fields_get` + empirical. **Prisma:** `prisma_*`. **GitHub:** `github_*`. **Security:** `snyk_*`. **Browser:** `playwright_*`/`chrome-devtools_*`. **websearch/webfetch** (prefer context7 for libs, shopify-dev for Shopify). **filesystem/memory/task-master/figma/sequential-thinking.** 

## 0. Product
- Build **Shopify ↔ Odoo Connector**, **multi-tenant**, **sync correctness first**, **minimal admin UI** (§12), **no design**. Section order. 
- Independent implementation; **no proprietary code/text/branding/assets copied from any app incl. OdooSyncO**; no private endpoints; public listings only. 

## 1. USER REQUIREMENTS (must have; user instruction = highest authority)
1. **App is TOTALLY FREE. No payment details required, ever. No billing.** **No app-charge scopes; no payment collection.** (Overrides plan §15/B1.) 
2. **Odoo demo + show connection.** Non-technical user can't inspect Odoo → provide a **demo of Odoo** + show **Odoo data connected with Shopify** + show **what shows in Shopify**. `make demo` + `docs/DEMO_ODOO_SHOPIFY.md`; real `make demo-env` (Docker Odoo 16-19 + seed) + real connected Shopify store. **Honest labeling when infra blocked; never invent data.** 
3. **Public app; no scope rejection from Shopify review.** **Choose scopes carefully: minimal, only what's used, incremental; no unused/wildcard; protected data needs approval.** `docs/SCOPES.md`, `docs/APP_REVIEW.md`. 
4. **No commit, no push, no deploy, no merge until owner explicitly asks.** Work on `phase/N-name`. 
5. **Create docs:** `docs/PROJECT_INSTRUCTIONS.md` (this file; all must-follow instructions) · `docs/CHANGELOG.md` (one-by-one EVERY change; **what AI changed in git**; append-only; largest) · `docs/PROJECT_FLOW.md` (project flow whichever done). 

## 2. Section 0 rules (must follow)
1. **Never guess external API.** Verify Shopify + Odoo against **current official docs** (shopify.dev, odoo.com/documentation); **record URL + date in `docs/VERIFIED_FACTS.md`**; `shopify-dev_validate` GraphQL before use. 
2. **Shopify GraphQL Admin API only.** One pinned version constant `SHOPIFY_API_VERSION="2026-10"`. 
3. **Multi-tenant day one.** Every tenant row `shopId`; data layer makes unscoped queries impossible (lint). 
4. **Idempotent + retry-safe everywhere.** 
5. **Never log secrets or raw PII.** Redact tokens/keys/emails/phones/addresses. 
6. Independent implementation; **no proprietary copying.** 
7. **Config over code** (mappings/directions/rules/schedules are merchant data). 
8. **Functionality over UI;** everything usable via §12 minimal admin + settings model; test effort on sync correctness. 
9. **Record deviations `docs/DECISIONS.md`.** 

## 3. Phase protocol (must follow)
Per phase: branch `phase/N-name` → implement + test → **`make verify` (lint+typecheck+unit+integration) PASS** → **`docs/PHASE_REPORT_N.md`** (built, run demo, test evidence, known gaps) → **run demo + paste output** → merge only when AC pass → **🛑 STOP + WAIT owner approval** (incl. commit/push per req 4). 
- **Blocked human-only:** don't stall/invent; build against mocks + local Docker Odoo; log `BLOCKED-HUMAN` `docs/BLOCKERS.md`; continue independent. 

## 4. Correctness rules (section 9/16; mandatory always-on AC §16)
Event→job→idempotent handler `shopId:entity:id:version`; ownership defaults; **loop prevention** (content hash + `lastWrittenBy`; drop self-events); conflicts; per-record serialization; backpressure; retry backoff+jitter; transient/permanent/mapping-missing; dead-letter; reconciliation; **dry-run everywhere**; **read-only audit**; **no duplicate customers/products/orders/invoices/credit notes/journal entries; no sync loops; no oversell from stale data; correct timezone(UTC)/currency/tax/discount; invoice totals = Shopify totals ±tolerance; rounding line; no timeouts on large imports; actionable logs; encrypted creds; complete uninstall cleanup; multi-store isolation; automated tests every direction.** 

## 5. Security/privacy (section 14/11)
Minimal scopes; session tokens; **HMAC raw-body constant-time**; mandatory `app/uninstalled`,`customers/data_request`,`customers/redact`,`shop/redact`; **complete uninstall cleanup + webhook removal + credential deletion**; **envelope-encrypted secrets + rotation**; no PII/secrets stored/logged unnecessarily; retention purge; **SSRF protection on Odoo URL** (HTTPS, DNS, block private/link-local/metadata, timeouts, size); rate limits; CSP; OWASP; dep audit; secrets scan; log-redaction tests; protected-data minimization + approval. 

## 6. Stack/layout (section 5)
TS strict; Node LTS; Shopify CLI + `@shopify/shopify-app-react-router`; Polaris basic; App Bridge; PostgreSQL+Prisma; Redis+BullMQ; Zod; Vitest+Testcontainers+Playwright; pino/OTel/Sentry; GitHub Actions; `docker-compose.yml` (§5.2; app PG+Redis; **odoo16/17/18/19** + own PG; modules `sale_management stock account delivery crm website_sale point_of_sale mrp product_expiry stock_account`; demo; bootstrap→`.env.odoo`; **seed**); layout §5.3. **`make verify`.** 

## 7. Odoo (section 6)
**16/17/18/19** (+20/21/22 later); no required module; **`OdooTransport` Json2+JsonRpc+XmlRpc**; **JSON-2 `POST /json/2/{model}/{method}` bearer+`X-Odoo-Database`** on 19+ primary; legacy RPC **deprecated 19+, removed Odoo22/Online21.1**; `GET /web/version`; `execute_kw`; **external API Custom-plan-only Odoo Online**; capability detection; versioned adapters; `fields_get`. Verified `docs/VERIFIED_FACTS.md`. 

## 8. Human prerequisites (section 2; blocked in sandbox → docs/BLOCKERS.md)
H1 Shopify Partner+app secret+dev store · H2 (opt) OdooSyncO observation · H3 protected customer data · H4 hosting · H5 name/logo/email/privacy · H6 approval · **+B-DOCKER (no Docker daemon here)**. **NOT needed: any payment (app free).** 

## 9. How to run
```
make setup && make verify
make check-odoo-mock        # no Docker
make demo                   # Odoo<->Shopify demo (no Docker/Shopify needed)
# Docker: make demo-env && make check-odoo && make demo
# Docker: sudo usermod -aG docker $USER   (or run on Docker host); make setup first
```
`make verify` self-contained. `make migrate`. `docs/PROJECT_FLOW.md`, `docs/CHANGELOG.md`, `docs/VERIFIED_FACTS.md`. 

## 10. Git
remote `origin`=https://github.com/rishabhpatel-rp/Shopify-Odoo-Connector-RP.git; branch `phase/N-name`; **no commit/push/merge/deploy until owner asks (req 4)**. `.gitignore` secrets.

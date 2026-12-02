# Shopify ↔ Odoo Connector: Master Implementation Plan (v3, OdooSyncO reference, functionality first)

> **Audience:** an AI coding agent working in an empty folder, plus the human owner who reviews its work.
> **Outcome:** a production-grade, multi-tenant, public Shopify App Store app that synchronizes Shopify and Odoo in both directions, with functional parity with **OdooSyncO – Odoo ERP Connector** (Techspawn Solutions, `apps.shopify.com/synco-odoo-connector`) plus extra reliability features.
> **Priority:** correctness of data synchronization. UI/UX is deliberately minimal (section 12). Do not spend effort on visual design, animations, or polish.
> **This file replaces v1 and v2.** It is self-contained.

---

## 0. How the agent must work (read first)

### 0.1 Rules
1. **Never guess an external API.** Anything marked **VERIFY** must be checked against current official docs (shopify.dev, odoo.com/documentation) before coding. Record each result in `docs/VERIFIED_FACTS.md` with URL and date.
2. **Shopify: GraphQL Admin API only.** Pin one API version in a single constant.
3. **Multi-tenant from day one.** Every tenant row carries `shopId`; the data layer makes unscoped queries impossible.
4. **Idempotent and retry-safe everywhere** (webhooks, jobs, Odoo writes, Shopify writes).
5. **Never log secrets or raw PII.** Redact tokens, Odoo API keys, emails, phones, addresses.
6. **Independent implementation.** Replicate observable behavior and workflows of the reference app. Do not copy its code, text, branding, or assets; do not scrape or call its private endpoints. Use only public listings, public docs, and material the owner supplies.
7. **Config over code.** Mappings, directions, rules, and schedules are merchant data.
8. **Functionality over UI.** Every feature must be fully usable through the minimal admin surface in section 12 and through the same settings model. Spend test effort on sync correctness, not on appearance.
9. **Record deviations** from this plan in `docs/DECISIONS.md` with a reason.

### 0.2 Phase protocol
For each phase: branch `phase/N-name` → implement and test → `make verify` (lint, typecheck, unit, integration) must pass → write `docs/PHASE_REPORT_N.md` (what was built, how to run the demo, test evidence, known gaps) → run the phase demo script and paste output → merge only when acceptance criteria (AC) pass. **Stop and wait for owner approval at each phase gate marked 🛑.**

### 0.3 When blocked by a human-only item
Do not stall or invent data. Build against mocks and local Docker Odoo, log it in `docs/BLOCKERS.md` as `BLOCKED-HUMAN`, and continue with independent work.

### 0.4 First actions in the empty folder
```
git init
README.md, Makefile (setup, dev, test, verify, lint, typecheck, migrate, demo-env)
docs/{DECISIONS,VERIFIED_FACTS,BLOCKERS,PARITY_MATRIX}.md
docker-compose.yml (section 5.2)
then Phase 0
```

---

## 1. Reference app and parity target

### 1.1 What was observed (public listing, verified by the agent again in Phase 0)
OdooSyncO positions itself as a Shopify↔Odoo connector with **no Odoo module required**, working with **Odoo 16+ on Odoo Online, Odoo.sh, and self-hosted**. Languages: English, Spanish, German, French. Launched August 2025.

Capabilities stated on the listing:
- Real-time sync of orders, refunds, cancellations, products, variants, images, customers, contacts, addresses, fulfillment and tracking
- **Paid Shopify orders become Odoo sale orders and invoices**
- **Shopify refunds become Odoo credit notes; Shopify payouts become Odoo journal entries**
- Two-way stock sync; Odoo warehouse stock mapped to each Shopify location; multi-location; expiry dates (Odoo lots/expiry); no overselling
- Automatic tax, discount, and price mapping; shipping lines; multi-currency; accounts receivable and general ledger flows
- **AI product mapping** (AI-suggested matches between Shopify and Odoo products), **metafield and attribute sync**
- **Order rules and an AI rule builder**; rule-based auto sync and manual exports; batch processing; delivery management
- **Sync logs with retry**
- **"Read-only first sync review" with AI checks** (an audit before any data is written) and onboarding help
- Import of all historical data
- Data access requested (this implies the Shopify scopes needed, VERIFY names): customers (read/edit), products/inventory/collections (edit), orders and fulfillments (including assigned, merchant-managed, and third-party fulfillment orders, and all order history), companies (read), Shopify Payments accounts and payouts (read), metaobjects (read), locales, locations, Markets, payment terms, product publications on sales channels, translations. Protected customer data access includes sensitive customer fields.

### 1.2 Plan tiers of the reference (important simplification)
The listing shows four tiers priced by the **merchant's Shopify plan** (Basic, Grow, Advanced, Plus), roughly $15, $20–25, $25–30, $30–35 per month, 14-day trial. The **feature lists are essentially identical across tiers** (unlimited order/refund/cancel sync, unlimited product/variant/image sync, two-way multi-location inventory, real-time fulfillment and tracking, customer/contact/address sync, tax/discount/price mapping). The differences are support level: free onboarding on Advanced, priority support and dedicated setup on Plus. Some older listing snapshots show fewer features on the lowest tier, so re-verify at build time.

**Consequence:** parity means shipping *all* features to every plan, and gating only by Shopify plan tier and support level. No complex feature-entitlement matrix is needed.

### 1.3 Differentiators (reliability and function, not design)
Per-entity ownership and field-level mapping; conflict detection/resolution; dry-run for every flow; replay of failed events; audit trail; optional companion Odoo module for push-based real time; multi-store and multi-company; abandoned-checkout → CRM lead (optional); B2B; CSV export; public API.

### 1.4 Odoo versions
Support 16, 17, 18 (legacy RPC), 19 (JSON-2 primary, RPC fallback), 20 and 21 as they arrive. The reference works on Odoo 16+, so **16 is in scope**.

---

## 2. Human prerequisites

| # | Item | Needed by |
|---|---|---|
| H1 | Shopify Partner account; an app created in the Partner Dashboard (client ID and secret); development stores (the owner already has one with OdooSyncO installed) | Phase 1 |
| H2 | **Observation of OdooSyncO on the dev store** during its 14-day trial: screenshots/recordings of each screen and setting, notes on what each does (optional but valuable; the plan does not depend on it) | Phase 0 |
| H3 | Protected customer data access request submitted in the Partner Dashboard | start Phase 1 |
| H4 | Hosting accounts (app host, managed Postgres, Redis), domain, error-tracking project | Phase 1 staging, Phase 12 |
| H5 | Final app name, logo, support email, privacy policy URL | Phase 11 |
| H6 | Approval at each 🛑 gate | all phases |

No Odoo purchase is needed: the agent runs Odoo locally in Docker. Add an Odoo Online trial only to test hosting-specific API limits.

---

## 3. Parity map: reference feature → this app's module

| Reference capability | Module | Phase |
|---|---|---|
| Orders → sale orders, invoices on paid | Orders, Accounting | 5, 6 |
| Refunds → credit notes; cancellations | Refunds | 6 |
| Payouts → journal entries | Payouts | 6 |
| Products, variants, images (Shopify ↔ Odoo) | Products | 4 |
| AI product mapping | Product matching | 4 |
| Metafield and attribute sync, metaobjects | Metafields | 7 |
| Two-way multi-location stock; expiry dates | Inventory | 5 |
| Customers, contacts, addresses | Customers | 5 |
| Fulfillment and tracking (incl. partial, third-party) | Fulfillment | 5 |
| Tax, discount, price mapping; shipping; multi-currency | Mappings | 5, 6 |
| Order rules, AI rule builder, batch, manual exports | Rules/automation | 8 |
| Sync logs with retry | Observability | 3 |
| Read-only first-sync review | Audit mode | 3, 5 |
| Historical import | Imports | 8 |
| Companies (B2B), Markets, locales, translations, publications, payment terms | Advanced data | 7 |
| English, Spanish, German, French | i18n | 8 |

---

## 4. Phase 0 investigation protocol

1. Re-read the public listing, the reference's public docs/FAQ (links on the listing), and 2–3 competitor listings; fill `docs/PARITY_MATRIX.md` with each capability, source (listing, docs, owner observation, assumed), and status.
2. Use owner material (H2) when supplied to confirm settings, defaults, and error messages. Items without confirmation stay marked `assumed`; they do not block work.
3. Verify and record all Shopify and Odoo facts needed later (section 6.1, webhook topics, scope names, mutation families, limits).

---

## 5. Architecture and environment

### 5.1 Architecture
```
Shopify (embedded minimal admin UI · webhooks · Admin GraphQL API)
        │
APP BACKEND (modular monolith, multi-tenant) + separate worker processes
  Web/API (React Router) · webhook receiver (verify, dedupe, 200 fast)
  Shopify adapter (GraphQL, bulk ops) · Odoo adapter (JSON-2 / JSON-RPC / XML-RPC)
  Sync engine: mapping, validation, dedupe, conflicts, rules
  PostgreSQL (Prisma) · Redis + BullMQ · envelope encryption (KMS)
        │
Odoo (per merchant) ◄──► optional companion Odoo module (signed push)
```
Modular monolith with independent workers; no microservices.

### 5.2 Stack and local environment
TypeScript (strict), Node LTS, Shopify CLI app template (React Router based; VERIFY), Polaris (basic components only), App Bridge; PostgreSQL + Prisma; Redis + BullMQ; Zod; Vitest, Testcontainers, Playwright (smoke only); pino, OpenTelemetry, Sentry; GitHub Actions.

`docker-compose.yml` provides (VERIFY image tags): app Postgres and Redis; `odoo16`, `odoo17`, `odoo18`, `odoo19` Community instances each with its own Postgres, modules `sale_management`, `stock`, `account`, `delivery`, `crm`, `website_sale`, `point_of_sale`, `mrp`, `product_expiry`, `stock_account`, demo data, and a bootstrap script creating an API user and key into git-ignored `.env.odoo`. Seed script: products with variants and images, several warehouses/locations, taxes, fiscal positions, pricelists, currencies, carriers, lots with expiry, customers, sample orders and invoices.

### 5.3 Repository layout
```
app/                       # minimal embedded admin (routes, forms)
packages/core/             # types, mapping engine, rules engine, conflict rules, hashing
packages/odoo-client/      # transports + model helpers
packages/shopify-client/   # GraphQL operations, bulk-op helpers
packages/sync/             # per-entity sync modules
packages/queue/            # jobs, workers, schedulers
packages/crypto/
odoo_module/shopify_connector_bridge/   # optional companion module (branch per version)
prisma/schema.prisma  docs/  tests/  scripts/  .github/workflows/
docker-compose.yml  Makefile
```

---

## 6. Odoo integration layer

### 6.1 API access (verified from Odoo documentation changes; re-VERIFY at build time)
| Odoo version | Legacy RPC (XML-RPC/JSON-RPC) | JSON-2 external API |
|---|---|---|
| 16, 17, 18 | active | absent (use RPC) |
| 19 | active, deprecated | active |
| 20, 21 | active, deprecated | active |
| 22 (Online 21.1) | removed | active |

Removal of RPC was postponed to 21.1/22. Odoo documents that external API access is only available on *Custom* pricing plans on Odoo Online. JSON-2 shape: `POST {base}/json/2/{model}/{method}` with `Authorization: bearer <API key>` and `X-Odoo-Database` headers (VERIFY details).

Implement `OdooTransport` with `Json2Transport`, `JsonRpcTransport`, `XmlRpcTransport`. On connect: detect version, choose adapter, and if external API access is blocked by plan or hosting, report exactly why. Operations: `searchRead`, `read`, `create`, `write`, `unlink`, `callMethod`, `searchCount`, `fieldsGet`, batching. Timeouts, retries with exponential backoff and jitter, per-tenant concurrency and rate limits, redacted logs.

### 6.2 Odoo models
`product.template`, `product.product`, `product.category`, `product.pricelist`, `product.attribute(.value)`, `res.partner`, `res.country(.state)`, `res.currency`, `sale.order(.line)`, `account.move`, `account.payment`, `account.tax`, `account.fiscal.position`, `account.journal`, `account.bank.statement(.line)` or journal entries for payouts (VERIFY best model per version), `stock.warehouse`, `stock.location`, `stock.quant`, `stock.lot`, `stock.picking`, `stock.move`, `stock.return.picking`, `delivery.carrier`, `res.company`, `ir.attachment`, `crm.lead`, `utm.*`. Confirm availability with `fieldsGet`.

### 6.3 Capability detection
Store in `odoo_connections.capabilities`: version, edition, installed modules, access rights, multi-company, currencies, warehouses, chosen adapter, external-API access result. Features that need missing Odoo modules are switched off with an explanation.

### 6.4 Companion Odoo module (optional, Phase 9)
Signed push of create/write/unlink events (HMAC, timestamp, replay protection), `x_shopify_id` fields and indexes, internal retry queue, branch per Odoo major version. Without it, polling on `write_date` is used, matching the reference's "no module needed" behavior.

---

## 7. Data model (Prisma, summarized)

```
Shop(id, domain, accessTokenEnc, scopes, shopifyPlan, installedAt, uninstalledAt, settings JSON)
OdooConnection(id, shopId, url, db, username, apiKeyEnc, version, edition, adapter,
               capabilities JSON, companyId, status, lastCheckedAt, bridgeSecretEnc?)
SyncSetting(id, shopId, entity, direction, masterSide, enabled, schedule, options JSON)
FieldMapping(id, shopId, entity, shopifyField, odooField, direction, transform, enabled)
RuleSet(id, shopId, entity, name, definition JSON, enabled, priority)      -- order/product rules
EntityLink(id, shopId, entity, shopifyId, odooModel, odooId, hashShopify, hashOdoo,
           lastWrittenBy, lastSyncedAt, status)  -- unique(shopId,entity,shopifyId), unique(shopId,entity,odooId)
MatchCandidate(id, shopId, entity, shopifyId, odooId, score, method, status)   -- product matching review
TaxMapping, PaymentMapping, ShippingMapping, LocationMapping, PricelistMapping, CarrierMapping, JournalMapping
SyncJob(id, shopId, entity, direction, trigger, status, attempts, payload, error, idempotencyKey, startedAt, finishedAt)
SyncLog(id, shopId, jobId?, level, entity, entityId, message, detail JSON, createdAt)
WebhookEvent(id, shopId, topic, shopifyWebhookId unique, receivedAt, status)
ConflictRecord(id, shopId, entity, entityLinkId, field, shopifyValue, odooValue, resolution, resolvedAt)
BulkOperation(id, shopId, type, shopifyOpId, status, resultUrl, createdAt)
HistoricalImport(id, shopId, entity, range JSON, status, progress, cursor, createdAt)
AuditRun(id, shopId, mode, status, summary JSON, findings JSON, createdAt)   -- read-only first sync review
PayoutLink(id, shopId, shopifyPayoutId, odooMoveId, status)
Subscription(id, shopId, plan, status, trialEndsAt, usage JSON)
Alert(id, shopId, channel, target, rules JSON)
ApiKey(id, shopId, hash, scopes, lastUsedAt)
```
Indexes: `(shopId, entity, status)`, `(shopId, createdAt)`. Purge logs by retention (default 90 days). Tokens and API keys use envelope encryption with a KMS-managed key and a rotation script.

---

## 8. Master feature checklist (build or explicitly defer)

**Connection:** C1 credentials with encrypted storage · C2 test connection with diagnostics · C3 version-aware adapters · C4 first-run flow: connect → audit (read-only) → mappings → dry-run → enable · C5 multi-store/multi-company · C6 hosting detection (Online, Odoo.sh, self-hosted) and plan-limit explanation · C7 companion module handshake

**Products:** P1 bulk import Odoo→Shopify · P2 link/import Shopify→Odoo · P3 two-way sync with per-field ownership · P4 variants/options · P5 images · P6 description, vendor, type, tags, SEO, status · P7 collections ↔ categories · P8 **product matching** (SKU, barcode, fuzzy name/attribute scoring, optional LLM assist, review queue) · P9 price, compare-at, cost, pricelists · P10 metafields ↔ Odoo fields, attributes, metaobjects · P11 channel publishing · P12 sync-now and bulk actions · P13 delete/archive policy · P14 bundles/kits

**Inventory:** I1 Odoo→Shopify levels · I2 Shopify→Odoo adjustments · I3 warehouses ↔ locations · I4 quantity type (on-hand/free/forecast) · I5 buffer · I6 reconciliation and drift report · I7 track-inventory flag · I8 **lots and expiry dates** (Odoo lot expiry exposed to Shopify via metafield or inventory attribute per setting) · I9 no-oversell guard

**Orders:** O1 order → `sale.order` · O2 auto-confirm · O3 **invoice on paid** · O4 updates · O5 cancellation · O6 refunds/returns · O7 partial refunds/fulfillments · O8 draft orders · O9 POS · O10 historical import · O11 **order rules** (filters and actions) · O12 gift cards, store credit, tips · O13 multi-currency · O14 Odoo→Shopify status/tag writeback · O15 batch processing and manual export

**Fulfillment:** F1 delivery done → Shopify fulfillment with tracking · F2 partial and multiple tracking numbers · F3 shipping method ↔ carrier/service product · F4 fulfillment orders, location routing, third-party/merchant-managed/assigned handling · F5 notify-customer toggle

**Customers:** U1 match by link, email, phone · U2 two-way field rules · U3 addresses as child contacts · U4 guests · U5 tags, consent, notes, company/VAT · U6 segments → Odoo tags/pricelists · U7 B2B companies · U8 duplicates and merge

**Accounting:** A1 tax mapping with fiscal positions · A2 discount mapping · A3 payment gateway → journal · A4 invoice post and payment registration · A5 **payouts → journal entries** and reconciliation helper · A6 pricelist/currency mapping · A7 tax-inclusive/exclusive handling · A8 receivable and ledger consistency checks

**CRM (optional):** R1 abandoned checkout → `crm.lead` · R2 lead update on conversion · R3 dedupe · R4 consent

**Operations:** X1 sync log with filters and retry (single/bulk) · X2 dead-letter handling · X3 status page (health, queue, last sync) · X4 schedules and manual runs · X5 CSV reports · X6 alerts (email/Slack) · X7 dry-run for all flows · X8 audit trail · X9 public API and outgoing webhooks · X10 historical imports with progress, pause/resume · X11 **read-only first-sync audit** · X12 AI rule builder (natural language → rule JSON, review before saving; optional) · X13 i18n (en, es, de, fr)

**Commercial:** B1 Billing API plans by Shopify tier · B2 trial and upgrade/downgrade · B3 support tooling · B4 App Store listing

---

## 9. Sync engine design

1. **Event → job → idempotent handler** with key `shopId:entity:id:version`.
2. **Ownership defaults**

| Entity | Master | Direction |
|---|---|---|
| Products, variants, SKU, barcode, price | Odoo | Odoo → Shopify |
| Inventory | Odoo | Odoo → Shopify (reverse optional, two-way supported) |
| Orders, payments, payouts | Shopify | Shopify → Odoo |
| Fulfillment/tracking | Odoo | Odoo → Shopify |
| Refunds/cancellations | Shopify | Shopify → Odoo |
| Customers | Both | Two-way, field rules |
| Collections/categories, metafields | Configurable | Configurable |
| Abandoned checkouts | Shopify | Shopify → Odoo CRM |

3. **Loop prevention:** content hash and `lastWrittenBy` on every write; drop events matching our last write.
4. **Conflicts:** if both sides changed since `lastSyncedAt`, apply field rule (master wins / newest wins / manual → `ConflictRecord`).
5. **Ordering:** serial per record through queue keys `shopId:entity:id`.
6. **Backpressure:** per-shop concurrency; read Shopify `extensions.cost.throttleStatus`; configurable low default for Odoo.
7. **Retries:** exponential backoff with jitter; classify transient / permanent / mapping-missing (park and auto-resume when mapped); dead-letter after max attempts.
8. **Reconciliation:** nightly per entity; more frequent for inventory.
9. **Dry-run and audit:** every handler supports `dryRun`. An **audit run** reads both systems with zero writes and produces findings: unmatched products, SKU duplicates, missing taxes/journals/warehouses, unmapped shipping/gateways, price and stock discrepancies, partner duplicates, unsupported variant counts, missing Odoo modules or rights.
10. **Correctness rules:** UTC timestamps; explicit currencies; never recompute taxes silently, map them; rounding differences within tolerance become an explicit rounding line; Odoo errors are mapped to actionable codes.

**Inbound channels:** Shopify webhooks (VERIFY topics): products, inventory, orders (create/updated/cancelled/paid), refunds, fulfillment-related, customers, collections, locations, checkouts, payouts (if available, otherwise poll), `app/uninstalled`, `app_subscriptions/update`, privacy topics. Flow: verify HMAC on raw body → dedupe by webhook ID → persist → enqueue → return 200. Odoo: companion push, `write_date` polling with cursor and overlap window, scheduled reconciliation. Manual: UI actions, bulk actions, CSV.

**Bulk and historical:** Shopify Bulk Operations (JSONL streamed) for large reads/writes; Odoo reads paged by id cursor; historical imports are resumable jobs with filters, progress, cancel, and never run inside a web request.

**Mapping engine:** declarative `FieldMapping` with transforms (identity, case, htmlToText, numberFormat, currencyConvert, lookup, template, sandboxed expressions with no I/O and a time limit). Ship defaults; unit-test every transform.

**Rules engine:** `RuleSet.definition` is JSON: conditions (tag, channel, financial/fulfillment status, vendor, collection, SKU pattern, country, total, date, customer tag) combined with and/or, and actions (sync/skip, hold for review, set warehouse, set salesperson/team, set fiscal position, set journal, add tag). The AI rule builder only translates natural language into this JSON and shows it for confirmation; rules execute deterministically.

---

## 10. Flow specifications

### 10.1 Products Odoo → Shopify
Fetch template, variants, attributes, images, category, pricelist price → map to Shopify product with options/variants (VERIFY mutation family and option/variant limits; apply merchant policy on overflow: skip, split, flag) → upload images via staged uploads, dedupe by checksum, keep order → link product, variants, inventory items → status from `active`/`sale_ok`/published. Edge cases: archived, missing SKU, duplicate SKU, single-variant, attribute renames, tax-inclusive prices, HTML descriptions.

### 10.2 Products Shopify → Odoo
Match SKU then barcode; create attributes/values on demand; images to `image_1920`/attachments; categories from collections/product type per setting.

### 10.3 Product matching (AI mapping)
For unlinked products on both sides: score candidates by exact SKU, exact barcode, then normalized title and attribute similarity (token and edit-distance based). Store `MatchCandidate` with score and method; auto-link above a high threshold only if the merchant enables it; otherwise queue for review. Optional LLM re-ranking (feature flag, Anthropic API, no PII beyond product titles/attributes) may suggest matches but never links without the same threshold or approval.

### 10.4 Inventory
Odoo → Shopify: quantity by selected type per mapped warehouse/location, minus buffer, via inventory mutation with idempotency/compare guards (VERIFY). Shopify → Odoo: for changes we did not cause, create a stock adjustment with reference. Lots/expiry: when `product_expiry` is installed, expose the nearest expiry date (and optionally quantities per lot) per setting; honor FEFO when choosing lots for outgoing orders per Odoo's own rules. Drift report with "fix now".

### 10.5 Orders Shopify → Odoo
Trigger created or paid (setting) → evaluate rules → resolve partner (link → email → phone → create; guests by email; billing/shipping child contacts deduped by address hash) → `sale.order` header (pricelist/currency, warehouse via location mapping, team/salesperson, `client_order_ref`, note, fiscal position) → lines by variant link with SKU fallback (unmapped policy: placeholder, skip, hold) → taxes via `TaxMapping`, discounts per setting, shipping/tips/gift cards as mapped service lines → confirm (setting) → **if paid: create invoice, post, register payment to the mapped journal with transaction reference** → optional Shopify writeback (tag/metafield with Odoo order name). Updates before delivery are applied; blocked after delivery unless allowed. Edge cases: multi-currency, rounding, partial payment, pre-orders, line properties, draft-order conversion, deleted products, very large orders, POS.

### 10.6 Fulfillment Odoo → Shopify
`stock.picking` done → resolve Shopify order → fulfillment orders (VERIFY API; handle assigned, merchant-managed, and third-party) → map picking lines → create fulfillment with tracking numbers, carrier, URL; partial and multi-location supported; `notifyCustomer` per setting; backorders and return pickings handled.

### 10.7 Refunds and cancellations
`refunds/create` → credit note (reversal) for refunded lines, shipping, and adjustments, linked to the original invoice; return picking and restock per Shopify's restock flag; partial refunds as partial credit notes. `orders/cancelled` → cancel the sale order if nothing delivered, else return/credit flow, else log with reason.

### 10.8 Payouts
Read Shopify Payments payouts and balance transactions (VERIFY scopes and API) → create an Odoo journal entry per payout using `JournalMapping` (bank, Shopify clearing, fees, refunds, chargebacks accounts) → link in `PayoutLink` → idempotent by payout ID → optional reconciliation helper that matches customer payments registered at order sync with the payout lines. Dry-run shows the planned entry first.

### 10.9 Customers
Match: link → email (case-insensitive) → phone → configurable field. Shopify → Odoo: name, email, phone, company, VAT, addresses, tags, consent, notes. Odoo → Shopify: partners flagged customer, field rules, never delete by default. Duplicate detection and optional merge. Honor redact webhooks.

### 10.10 Metafields, attributes, metaobjects, collections, publications, translations, B2B, pricelists
Pluggable `SyncModule`s on the same engine (`entity`, `fetchDelta`, `toDestination`, `apply`, `hash`, `reconcile`). Metafield ↔ Odoo field mapping is data-driven via `FieldMapping`.

### 10.11 CRM
Abandoned checkout → match/create partner → `crm.lead` with products, value, recovery URL, source; update or close when the checkout converts; honor marketing consent; dedupe per checkout token.

---

## 11. Phased roadmap (functionality first)

### Phase 0: Environment and verification 🛑
Implement 0.4 and 5.2; verify and record facts; fill `PARITY_MATRIX.md` (section 4).
**AC:** `make setup` works from a clean clone; Odoo 16/17/18 (RPC) and 19 (JSON-2) each answer a scripted `searchRead`; matrix committed.
**Demo:** `make demo-env` prints versions and seeded record counts.

### Phase 1: Skeleton and platform 🛑
Scaffold app; managed install with minimal scopes (add scopes incrementally per feature; list in 1.1 as the eventual set, VERIFY names); session-token auth; tenant-scoped data layer with a lint rule; webhook receiver (HMAC, dedupe, enqueue); privacy and uninstall webhook stubs; encryption package.
**AC:** installs and reinstalls on the dev store; invalid HMAC rejected; tenant-isolation test passes.

### Phase 2: Odoo connectivity 🛑
`odoo-client` with three transports, version/edition detection, capability diagnostics, retry and limits; connection form with readable errors (wrong DB, bad key, blocked API/plan, missing modules, insufficient rights); encrypted storage and rotation.
**AC:** against Odoo 16–19: connect, diagnose, `searchRead`, create/read/delete a partner; failures give clear messages; secrets never in logs.

### Phase 3: Sync engine, logs, audit 🛑
Queue, workers, idempotency store, retry, dead-letter, per-record serialization, throttles; settings, mapping, and link services; mapping and rules engines; dry-run; conflicts; sync log with retry; **audit run (read-only first-sync review)**.
**AC:** chaos tests (kill worker mid-job, duplicate and out-of-order events, Odoo down 10 minutes, Shopify 429s) end with no duplicates and eventual consistency; audit run writes nothing (verified by write-spy tests).

### Phase 4: Products, matching, collections 🛑
Flows 10.1–10.3, bulk initial import, variants/options, images, categories ↔ collections, schedules, bulk actions.
**AC:** import 5,000 products with variants and images in a documented time within API limits; re-run produces zero writes; edits propagate per ownership; loops prevented; matching review queue works; option-limit policy tested.

### Phase 5: Inventory, customers, orders, fulfillment (MVP) 🛑
Flows 10.4, 10.5, 10.6, 10.9; tax, discount, shipping, location mappings with auto-suggest; order rules; historical order import; first-run flow complete.
**AC:** scripted end-to-end: Shopify test orders (guest and registered, discounts, shipping, taxes, multi-line, paid) appear in Odoo as confirmed orders with posted invoices and payments whose totals match; delivery validated in Odoo → Shopify fulfillment with tracking; stock consistent in both systems.

### Phase 6: Refunds, payouts, currency 🛑
Flows 10.7 and 10.8; partial fulfillment; multi-currency; status writeback; customer extras; audit trail.
**AC:** scenarios: full and partial refund, cancel before and after delivery, partial shipment, multi-currency order, two gateways, payout with fees and refunds posts a balanced journal entry; totals reconcile with Shopify reports.

### Phase 7: Advanced data 🛑
Metafields/attributes/metaobjects, lots and expiry, bundles, channel publishing, translations, draft orders, POS, gift cards/tips, B2B companies, segments, pricelist ↔ market/catalog, CRM (10.11).
**AC:** each feature has an integration test and a documented limitation list.

### Phase 8: Automation, imports, reports, i18n 🛑
Rules builder (deterministic JSON editor plus optional AI translation), schedules, manual exports, batch processing, resumable historical import manager, CSV reports, English/Spanish/German/French strings.
**AC:** 50,000-record historical import completes resumably without request timeouts; rule test matrix includes/excludes correctly; reports match DB counts.

### Phase 9: Real-time bridge, alerts, performance 🛑
Companion Odoo module per version, signed push endpoint, fallback to polling; email/Slack alerts; load tests (50 orders/min per shop, 10 busy shops).
**AC:** documented Odoo→Shopify latency with and without the module; alerts fire in drills; results in `docs/PERFORMANCE.md`.

### Phase 10: Multi-store, API, billing 🛑
Multi-store/multi-company, public API with keys and outgoing webhooks, retention settings; Billing API with plans by Shopify tier (section 15), trial, upgrade/downgrade, `app_subscriptions/update`.
**AC:** two shops to one Odoo (separate companies) without cross-contamination; install → trial → subscribe → upgrade → downgrade → cancel behaves (use test charges).

### Phase 11: Compliance, security, listing 🛑
Full privacy webhooks (`customers/data_request`, `customers/redact`, `shop/redact`); complete `app/uninstalled` cleanup including webhook removal and credential deletion; protected-data minimization; OWASP checks, dependency audit, secrets scan, rate limiting, CSP, **SSRF protection** on the Odoo URL (HTTPS, DNS resolution, block private/link-local/metadata ranges, timeouts, size limits), log-redaction tests; run Shopify's current review checklist (VERIFY); listing assets and text.
**AC:** privacy and deletion tests green; `docs/SECURITY.md` signed off.

### Phase 12: Soak, beta, launch 🛑
7-day staging soak; beta with 5–10 merchants; runbook; backup/restore drill; help articles; submission.
**AC:** no Sev-1 in soak; restore tested; monitoring live; submitted.

---

## 12. Minimal admin surface (functional only)

Plain Polaris components, server-rendered forms, no custom styling or animation. Required routes, each exposing the full underlying setting or action:

| Route | Function |
|---|---|
| `/connection` | Odoo URL, DB, user, API key; test; diagnostics output; rotate key; adapter and hosting/plan notes |
| `/audit` | Start read-only audit; view findings; export |
| `/settings` | Per-entity: enable, direction, master, schedule, options (generated from the settings catalog) |
| `/mappings` | Tabs for taxes, gateways, shipping/carriers, locations ↔ warehouses, pricelists, journals, custom fields; unmapped warnings and suggestions |
| `/matching` | Product match candidates: approve, reject, manual link |
| `/rules` | JSON/form rule editor, enable/disable, test against a sample order |
| `/records` | Per entity: table with sync status, Odoo link, bulk sync, retry |
| `/imports` | Start/pause/resume/cancel historical imports, progress |
| `/logs` | Filters, redacted detail, retry single/bulk, CSV |
| `/conflicts` | Side-by-side values, resolve |
| `/status` | Health, queue depth, last sync per entity, error count |
| `/billing` | Plan, trial, upgrade |

Requirements: server-side pagination, clear error messages with error codes, English with i18n-ready strings. Nothing more is required for UI in this phase.

---

## 13. Settings catalog (minimum)

- **Product:** master side, synced fields, create-only vs update, unmapped-SKU policy, archive policy, images, variant-limit policy, publish rule, matching thresholds
- **Inventory:** quantity type, warehouse→location map, buffer (absolute/percent), reverse sync, lots/expiry exposure, schedule
- **Orders:** trigger (created/paid), rules, auto-confirm/invoice/pay, salesperson/team, warehouse routing, unmapped-product policy, rounding tolerance, service products for shipping/discount/tip
- **Fulfillment:** notify customer, carrier name map, partial allowed
- **Customers:** match keys, guest handling, two-way field rules, VAT/company, tag mapping
- **Accounting:** tax-inclusive handling, journal per gateway, payout journal mapping, currency policy
- **CRM:** enable, stage, team, source, consent rule
- **Operations:** retries, backoff, log retention, alert channels, concurrency limits

---

## 14. Security and privacy

Minimal scopes added incrementally; session tokens for the embedded UI; HMAC on raw bodies with constant-time compare; envelope-encrypted secrets with rotation; store IDs and hashes rather than PII copies where possible; honor redact/data-request webhooks; retention purges; tenant-isolation tests; SSRF-protected Odoo calls; signed, replay-protected companion payloads; rate limits per shop and IP; privacy policy, DPA template, subprocessor list, incident response plan. The data access the reference requests (customer sensitive data, Shopify Payments payouts) requires protected-data approval, so request only what enabled features need.

---

## 15. Plans (proposal)

Mirror the reference's structure: **price by the merchant's Shopify plan, same features on every tier**, with support differences.

| Tier | Shopify plan | Suggested price | Extras |
|---|---|---|---|
| Basic | Basic | ~$15/mo | Email/chat support |
| Grow | Grow | ~$20–25/mo | Email/chat support |
| Advanced | Advanced | ~$25–30/mo | Free onboarding |
| Plus | Plus | ~$30–35/mo | Priority support, dedicated setup |

14-day trial, annual discount. Detect plan tier from the shop and gate through a single `plans.ts`. Optional add-ons later: companion real-time module, multi-store, public API.

---

## 16. Testing strategy (functional emphasis)

| Layer | What | Tools |
|---|---|---|
| Unit | transforms, mapping, rules, hashing, conflict rules, matching, crypto, client parsing | Vitest |
| Contract | recorded Shopify GraphQL and Odoo responses per version | fixtures + schema validation |
| Integration | every sync direction against Docker Odoo 16–19, Postgres/Redis via Testcontainers | Vitest |
| Scenario/E2E | real dev store + Docker Odoo: install, connect, audit, import, order lifecycle, refund, payout | scripts + Vitest |
| Chaos | duplicates, out-of-order, worker kill, 429/5xx, Odoo timeouts | custom harness |
| Load | order bursts, 50k-product import | k6 |
| Security | auth, tenant isolation, SSRF, HMAC, dependency scan | CI |
| UI smoke | each route loads and submits | Playwright |

Coverage target 85% on `packages/*`. Every bug fix adds a regression test.

**Mandatory acceptance criteria (always on):** no duplicate customers, products, orders, invoices, credit notes, or journal entries; no sync loops; automatic retry with backoff; configurable conflict handling; accurate multi-warehouse inventory and no oversell from stale data; correct timezone, currency, tax, and discount handling (invoice totals equal Shopify totals within tolerance); no timeouts on large imports; actionable logs; encrypted credentials; complete uninstall cleanup; multi-store isolation; automated tests for every sync direction.

---

## 17. Observability and operations

Structured logs with `shopId`, `jobId`, `entity`, `correlationId`. Metrics: queue depth/latency, job outcomes by entity, API cost, webhook lag, Odoo latency, drift. Alerts: stuck queue, failure spike, webhook lag, DB/Redis health. Runbook entries: orders not syncing, inventory mismatch, Odoo unreachable or API blocked by plan, webhook backlog, billing mismatch, data-deletion requests, payout mismatch.

## 18. Documentation deliverables

`README.md`, `docs/ARCHITECTURE.md`, `DECISIONS.md`, `VERIFIED_FACTS.md`, `BLOCKERS.md`, `PARITY_MATRIX.md`, `FLOWS.md`, `ODOO_SETUP.md` (merchant-facing: API user and key, access rights, modules, per-hosting notes, plan limits), `MAPPING_GUIDE.md`, `API.md`, `RUNBOOK.md`, `SECURITY.md`, `PERFORMANCE.md`, `PHASE_REPORT_N.md`, an error-code catalog (`E_ODOO_AUTH`, `E_ODOO_API_BLOCKED`, `E_MAPPING_TAX_MISSING`, …) with cause and fix text.

## 19. Definition of done

1. Every item in section 8 is implemented and tested, or deferred with a reason in `DECISIONS.md`.
2. `PARITY_MATRIX.md` shows every reference capability in section 1.1 covered, with differentiators from 1.3.
3. All phase ACs pass in CI and on staging.
4. Idempotency, loop-prevention, and tenant-isolation tests are green.
5. A new merchant can install, connect Odoo, run the audit, set mappings, and see an order flow Shopify → Odoo (confirmed, invoiced, paid) → fulfillment back to Shopify, unaided, in under 30 minutes.
6. Privacy webhooks, billing, and protected-customer-data requirements pass review.
7. Docs and runbook complete; backup/restore drill done.
8. Soak and beta show no data loss or duplicate records.

## 20. Risks

| Risk | Mitigation |
|---|---|
| Odoo API access varies by version, hosting, and plan; RPC being removed | Transport adapters, capability detection with explicit UI message, CI against Odoo 16–19 |
| Parity based on a public listing, not full hands-on | Phase 0 matrix with `assumed` markers; owner observation of the dev-store install; recheck before launch |
| Protected customer data and Payments payout access reviews delay launch | Submit early, request only needed scopes, minimize stored data |
| Tax, pricelist, currency mismatches | Audit run, mapping validation, dry-run, rounding line, scenario tests |
| Webhook loss or duplicates | Dedupe, reconciliation, idempotency |
| Sync loops | Hash and `lastWrittenBy` guards with tests |
| Weak self-hosted Odoo overloaded | Per-tenant throttle, adaptive backoff, off-peak bulk |
| Accounting entries wrong (invoices, credit notes, payouts) | Balanced-entry assertions, scenario suite, dry-run previews |
| Unverified AI output | Phase gates, demos, `make verify`, owner approval at each 🛑 |

---

## 21. Prompt to give the coding agent

> You are building the product described in `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md` in this empty repository. Read the whole file first. Follow section 0 exactly: verify external APIs before using them, work phase by phase on branches, run `make verify`, write a phase report with a demo, and stop for my approval at each 🛑 gate. Prioritize sync correctness over UI; the admin UI stays minimal (section 12). Start with Phase 0 and section 0.4. When something needs a human (credentials, screenshots, decisions), log it in `docs/BLOCKERS.md` and continue with work that does not depend on it. Do not copy any proprietary code, text, or assets from any existing app.

---

## 22. Improvements and hardening (added after Phase 0 review — mandatory to address before launch)

> These items were identified during the post-Phase-0 plan audit. Each is either a **gap** that could prevent a fully working production app, or a **method improvement** that reduces risk in a later phase. Each improvement is tagged with the phase where it must be resolved and a severity: 🔴 blocks launch · 🟡 degrades experience · 🟢 nice-to-have.

---

### 22.1 Phase 10 billing section must be removed / replaced (🔴 Phase 1)
**Issue:** `docs/DECISIONS.md` D-011 declares the app is **totally free** and overrides §15, but Phase 10 still contains a full Billing API implementation task (B1–B4, `appSubscription*`, trial/upgrade/downgrade). Leaving that work in the plan will waste effort and may accidentally add billing scopes, which Shopify review will reject.
**Fix:** Replace Phase 10's billing section with multi-store/multi-company only. Delete B1–B2, the `/billing` route from §12, and the `Subscription` table from §7 (or repurpose it as a free-plan-only audit row). Remove `app_subscriptions/update` webhook handling (irrelevant for free apps). Update §19 Definition of Done item 6 to remove "billing" check. Record this change as `D-015` in `docs/DECISIONS.md`.

---

### 22.2 Docker access must be unblocked before Phase 2 (🔴 Phase 1 / Human)
**Issue:** B-DOCKER in `docs/BLOCKERS.md` means no live Odoo 16–19 integration test has ever run. Phase 2 builds the entire Odoo client on those transports; Phase 3 adds the queue/worker; Phase 5 is the order/inventory MVP. Without real Odoo, every transport assumption is unverified.
**Fix:** Owner must confirm Docker access on the development host (`sudo usermod -aG docker $USER`, re-login) **before** starting Phase 2. Add this as a Phase 1 gate item. Phase 2 AC must include at least one `make check-odoo` run against real Docker Odoo printed in the phase report.

---

### 22.3 Shopify API version quarterly update SOP (🔴 Phase 1)
**Issue:** `SHOPIFY_API_VERSION = "2026-10"` is pinned in one constant (correctly, per §0.2), but there is no documented process for bumping it when a new stable quarter ships. Shopify supports each version for ≥12 months; failing to bump means the app eventually hits a deprecated or removed API shape.
**Fix:** Add `docs/API_VERSION_POLICY.md` in Phase 1:
- Bump schedule: within 60 days of each quarterly release (Jan/Apr/Jul/Oct).
- Process: bump constant → run `shopify-dev_validate` on every GraphQL operation → run full test suite → update `docs/VERIFIED_FACTS.md` → record in `docs/DECISIONS.md` as `D-016+`.
- Add a CI step that warns (not fails) when the pinned version is older than 2 quarters.

---

### 22.4 Webhook re-registration when scopes change (🔴 Phase 1)
**Issue:** Webhooks are registered at install time. As later phases add scopes (metafields in Phase 7, payouts in Phase 6, etc.), the existing webhook subscriptions do NOT automatically gain access to data covered by the new scopes. Additionally, `webhookSubscriptionCreate` with an already-registered topic returns an error; the app must use `webhookSubscriptionUpdate`.
**Fix:** Build a `WebhookManager` service (Phase 1) that:
1. Keeps a canonical list of `{topic, callbackUrl}` per feature flag.
2. On install and on `app_scopes_update` webhook: diff the desired list against currently-registered subscriptions; create/update/delete as needed.
3. Exposes a `/webhooks/sync` admin action for manual re-registration.
4. Logs all registration changes in `SyncLog`.

---

### 22.5 Currency exchange-rate sync strategy (🔴 Phase 6)
**Issue:** §10.5 (Orders) and §10.8 (Payouts) require multi-currency handling, but neither specifies which exchange rate to use when Shopify and Odoo disagree. Shopify stores the rate-at-capture on the order. Odoo has its own `res.currency.rate` table. Applying Odoo's current live rate to a historic order will produce wrong invoice totals.
**Fix:** Add to §13 Settings: `currency_rate_policy` with options:
- `shopify_order_rate` (default): use `presentmentCurrencyRate` from the Shopify order; write this as the rate on the Odoo invoice line/currency field.
- `odoo_live_rate`: use Odoo's current rate (acceptable only when both systems are always in the same currency zone).
- `manual`: block sync until the merchant reviews.
  Document this in `docs/MAPPING_GUIDE.md` and add a scenario test: order placed at rate 1.2, synced a day later when Odoo rate is 1.3 — verify the correct rate was used.

---

### 22.6 Odoo Community vs Enterprise feature gating (🔴 Phase 2)
**Issue:** Several features in §8 require Odoo Enterprise: multi-company (`res.company` write), pricelists (`product.pricelist` with multiple entries), advanced accounting (`account.payment.register` wizard differs), and some `delivery.*` features. The plan's capability detection (§6.3) stores `edition` but no code path currently gates features on it.
**Fix:** Extend `odoo_connections.capabilities` JSON with an `enterprise: boolean` field (detect via presence of `base_setup` + `account_accountant` modules, or `ir.module.module` search for `enterprise` modules). Add a capability-check helper `requiresEnterprise(cap: OdooCapabilities): boolean`. Gate: pricelists, multi-company, `account.payment.register` wizard path, advanced `delivery.carrier` features. Show a clear UI message on `/connection` diagnostics when a feature requires Enterprise but Community is detected.

---

### 22.7 Shopify Plus feature gating (🔴 Phase 5)
**Issue:** B2B / Companies (`read_companies` scope), draft orders for B2B, and certain fulfillment order types (assigned fulfillment) are only available on Shopify Plus. The plan adds these in Phase 7 but does not gate them on `shop.plan.partnerDevelopment || shop.plan.shopifyPlus`.
**Fix:** Add `shopPlan` to the `Shop` table (already in §7: `shopifyPlan`). On install and on `SHOP_UPDATE` webhook: read `shop { plan { displayName partnerDevelopment shopifyPlus } }` and persist. Wrap all Plus-only features (B2B, assigned FO, `read_companies` scope request) with `requiresPlus(shop)` checks. Display a clear notice on `/settings` for non-Plus merchants.

---

### 22.8 Zero-downtime Prisma migration strategy (🔴 Phase 3)
**Issue:** The plan uses `prisma migrate deploy` but gives no guidance on deploying schema changes without taking the app down. For a multi-tenant production app, a migration that locks the `EntityLink` or `SyncJob` table (the two busiest tables) will cause missed webhooks and failed jobs.
**Fix:** Add `docs/MIGRATION_STRATEGY.md` in Phase 3:
1. Use **expand-contract** pattern: add column → deploy app that reads both old and new → backfill → drop old.
2. Never add a NOT NULL column without a default or in a separate transaction.
3. Never rename a column in one step (add new, copy data, drop old).
4. All migrations run in a maintenance window for major table rewrites.
5. `make migrate-deploy` runs `prisma migrate deploy` (not `dev`) with a `--timeout` flag and a pre-flight check that estimates lock duration.

---

### 22.9 Staged upload / large image retry strategy (🟡 Phase 4)
**Issue:** §10.1 says images are uploaded via `stagedUploadsCreate` → PUT to S3 → `fileCreate`. Each step can fail independently. If the S3 PUT times out at 29MB, retrying the entire flow wastes a `stagedUploads` quota slot. Currently §9 retry logic only covers job-level retries, not the multi-step upload chain.
**Fix:** Implement `ImageUploader` as a resumable sub-job:
1. Store the staged upload URL and resource URL in the job `payload` after the first `stagedUploadsCreate` call.
2. On retry, detect whether the staged URL is still valid (Shopify staged URLs expire in ~20 min); only re-call `stagedUploadsCreate` if expired.
3. Deduplicate by image content hash: if `hashShopify` on the existing `EntityLink` matches, skip the upload entirely.
4. Add chaos test: kill the worker between S3 PUT and `fileCreate`; verify the image is correctly uploaded on the next run.

---

### 22.10 Shopify Metafields namespace planning (🔴 Phase 7)
**Issue:** Shopify reserves certain metafield namespaces (e.g., `global`, `shopify`). App-owned metafields must use the app's reserved namespace (registered via `metafieldDefinitionCreate` with `ownerType` and `namespace`). Using `custom` or any unreserved namespace will conflict with merchant-created metafields and can be deleted by the merchant.
**Fix:**
1. Register the app's namespace as `shopify-odoo` (verify name rules at Phase 7 with `shopify-dev_validate`).
2. All metafields created by this connector use `namespace: "shopify-odoo"` exclusively.
3. Add a migration route on upgrade that re-registers metafield definitions if the namespace changes.
4. Document in `docs/MAPPING_GUIDE.md` that merchants cannot use `shopify-odoo.*` for their own metafields.

---

### 22.11 Odoo record-locking and cron interference (🟡 Phase 5)
**Issue:** Odoo runs its own scheduled actions (stock reordering rules, account reconciliation cron, delivery status updates) that can hold row-level locks on `sale.order`, `stock.quant`, and `account.move`. If the connector tries to write these records simultaneously, it gets a `psycopg2.errors.LockNotAvailable` or Odoo HTTP 500 (which surfaces as `E_ODOO_SERVER`). The current retry strategy does not distinguish this case.
**Fix:**
1. Classify Odoo `E_ODOO_SERVER` responses with body matching `LockNotAvailable` or `deadlock` as transient → use a short-jitter retry (1–3 s, up to 5 attempts) separate from the standard exponential backoff.
2. Add to `ODOO_SETUP.md`: recommend disabling or rescheduling conflicting Odoo crons during large historical imports.
3. Add chaos test: simulate concurrent write from Odoo cron mock → connector retry recovers.

---

### 22.12 Shopify webhook exhaustion and reconciliation cadence (🔴 Phase 3)
**Issue:** Shopify retries a webhook up to 19 times over ~48 hours. After that, the event is permanently lost. The plan has a nightly reconciliation job (§9 point 8) but does not specify how it detects the gap caused by permanently-lost webhooks. For orders, a gap in `order.updatedAt` sequence means a lost update will silently persist.
**Fix:**
1. Each reconciliation job for orders/inventory/customers uses a **cursor-based full scan** of Shopify data modified since `lastSyncedAt - overlap_window` (default 24 h for orders, 1 h for inventory).
2. Any Shopify entity whose `updatedAt` is newer than the matching `EntityLink.lastSyncedAt` is re-enqueued for sync, regardless of whether a webhook was received.
3. Add to `SyncJob` table: `source: 'webhook' | 'reconciliation' | 'manual' | 'schedule'` for observability.
4. Alert if reconciliation job finds >50 gaps in a single run (indicates webhook infrastructure problem).

---

### 22.13 App Bridge v4 / session-token security (🔴 Phase 1)
**Issue:** The plan mentions App Bridge and session-token auth but does not specify the exact patterns. For the React Router template, the embedded admin must use `useAppBridge` + `authenticatedFetch` for all server requests; the server must validate the session token on every request using `@shopify/shopify-app-react-router/server`'s `authenticate.admin()`. Missing this means the UI routes are either broken or unauthenticated.
**Fix:** In Phase 1, explicitly implement:
1. Server: every loader and action calls `await authenticate.admin(request)` before any data access.
2. Client: all fetch calls use `authenticatedFetch` from `useAppBridge` or the equivalent React Router `useFetcher`/`useLoaderData` pattern.
3. Set `Content-Security-Policy` and `X-Frame-Options` headers correctly for Shopify's iframe embedding (Shopify handles `frame-ancestors`; the app must NOT set a conflicting CSP).
4. Add an integration test: unauthenticated request to any route returns 401 (or redirect to Shopify OAuth).

---

### 22.14 Complete E_* error-code catalog (🟡 Phase 3)
**Issue:** §18 mentions an error-code catalog (`E_ODOO_AUTH`, `E_MAPPING_TAX_MISSING`, …) with cause and fix text, but no central source of truth is defined. Each phase adds codes ad-hoc, making it impossible to show consistent actionable messages in the UI or docs.
**Fix:** Create `docs/ERROR_CODES.md` in Phase 3 as a single source of truth. Format:

```markdown
| Code | Category | Cause | User-visible message | Programmatic fix |
|------|----------|-------|----------------------|------------------|
| E_ODOO_AUTH | connection | Bad API key or username | "Odoo credentials rejected. Re-enter your API key." | Re-prompt credentials |
| E_ODOO_API_BLOCKED | connection | Custom plan required on Odoo Online | "Odoo Online API access requires the Custom plan." | Link to Odoo upgrade |
| E_MAPPING_TAX_MISSING | mapping | Shopify tax rate has no Odoo counterpart | "Tax rate X% is not mapped." | Link to /mappings |
...
```

Every `throw new SyncError(code, ...)` in the codebase must reference a code that exists in this catalog. Add a CI lint step that cross-checks error throws against the catalog file.

---

### 22.15 Shopify App Store review preparation (🔴 Phase 11 — start earlier)
**Issue:** The plan defers all App Store submission preparation to Phase 11, but the Shopify App Store review process typically takes **2–6 weeks** and can require multiple revision rounds that force code changes. Starting review preparation only in the final phase means a failed review blocks the entire launch.
**Fix:**
1. **Phase 1:** Submit the app listing as "unlisted" immediately after installation works. This reserves the listing and starts the clock on any protected-data review.
2. **Phase 3:** Complete the privacy webhook handler stubs to a reviewable state (they must return 200 and log; full data deletion is Phase 11, but the endpoint must exist).
3. **Phase 7:** Run `shopify app security-check` (or equivalent VERIFY at Phase 7 for the current CLI command) for the first time and fix any blockers.
4. **Phase 11:** Full review run; listing assets; demo store with scripted test scenario for the reviewer.
5. **Phase 12:** Handle review feedback before soak, not after.

Add `H7` to §2 prerequisites: "Shopify App Store review submission — target Phase 1 for draft listing, Phase 11 for final submission."

---

### 22.16 Feature-flag / gradual rollout system (🟢 Phase 9)
**Issue:** Beta launch in Phase 12 is all-or-nothing per merchant. If a Phase 7 or 8 feature (metaobjects, AI rule builder) has a bug in production, the only option is a full rollback. The plan has no per-merchant or per-feature toggle.
**Fix:** Add a `FeatureFlag(id, shopId nullable, flag, enabled, overrideUntil)` table in Phase 3's schema (Phase 9 implementation). Rules:
- `shopId = null` = global default.
- `shopId = X` = per-merchant override.
- Flags: `metaobjects_sync`, `ai_rule_builder`, `companion_module`, `payout_journal`, `historical_import_v2`, `crm_abandoned_checkout`.
- Flags are checked in the sync engine, workers, and UI routes before those code paths execute.
- Flags default OFF for risky new features; turned on per merchant during beta; turned ON globally after soak.

---

### 22.17 Data residency and GDPR transfer basis (🟡 Phase 11)
**Issue:** The plan stores `accessTokenEnc` (Shopify access token), customer address hashes, and potentially order PII in a PostgreSQL database. §14 lists a DPA template and subprocessor list but does not specify:
- Which cloud region the database is hosted in.
- The legal transfer basis for EU merchant data.
- Whether the merchant can choose region.
**Fix:**
1. Add to §2 prerequisites `H8`: "Confirm hosting region (EU or US) for the managed PostgreSQL. If EU merchants are targeted, choose an EU-region provider and document the data residency in the privacy policy."
2. In `docs/SECURITY.md`: document transfer basis (Standard Contractual Clauses for EU→US, or EU-only hosting for EU merchants).
3. Store `Shop.dataRegion` for future multi-region support.
4. The DPA template (§18) must name the actual sub-processors (Postgres host, Redis host, error-tracking provider, optional LLM provider for AI features) with their own DPA links.

---

### 22.18 Additional risks (extend §20 table)

| Risk | Mitigation |
|---|---|
| Shopify App Store review takes 2–6 weeks + revision rounds | Start listing in Phase 1 (§22.15); complete privacy webhooks in Phase 3 |
| `2026-10` API version becomes unsupported before launch | Quarterly version bump SOP (§22.3); CI warning step |
| Webhook re-registration silently fails | `WebhookManager` with diff-and-repair on scope update (§22.4); `/webhooks/sync` admin action |
| Multi-currency rate disagreement between Shopify and Odoo | `currency_rate_policy` setting (§22.5); default = Shopify order rate |
| Odoo Enterprise-only features used on Community install | Capability detection + graceful degradation (§22.6) |
| Plus-only B2B features requested by non-Plus merchants | `shopifyPlan` gating (§22.7) |
| Schema migration locks high-traffic tables in production | Expand-contract migration pattern (§22.8) |
| Large image staged upload partially completes; retry duplicates upload | Resumable `ImageUploader` sub-job with URL caching (§22.9) |
| Connector metafields overwrite merchant custom metafields | Reserved `shopify-odoo` namespace (§22.10) |
| Odoo cron locks cause silent `E_ODOO_SERVER` on order writes | Lock-aware transient retry classifier (§22.11) |
| Webhook permanently lost after 19 Shopify retries | Cursor-based reconciliation covering last 24 h (§22.12) |
| Embedded iframe auth missing `authenticatedFetch` → silent 401 | Phase 1 auth integration test (§22.13) |
| Error codes added ad-hoc per phase; UI shows raw codes | Central `ERROR_CODES.md` + CI cross-check (§22.14) |
| Billing phase still in plan despite free-app decision | Remove billing work from Phase 10 (§22.1) |
| Docker blocker means real Odoo never tested | Unblock before Phase 2 (§22.2) |
| Feature bug in production requires full rollback | Per-merchant feature flags (§22.16) |
| EU data residency / GDPR transfer basis undocumented | Region selection + DPA naming (§22.17) |

---

### 22.19 Method improvements (process, not features)

**M1 — Run `shopify-dev_validate` as a CI step, not just a dev step.**
Add a GitHub Actions job that runs `shopify-dev_validate` on every PR that touches `packages/shopify-client/src/operations/`. Prevents merging unvalidated GraphQL operations that will break in production.

**M2 — Seed Shopify test store with deterministic data.**
In Phase 4, create a `scripts/shopify/seed-dev-store.ts` that uses `productCreate`, `customerCreate`, `draftOrderCreate` mutations to put known products/customers/orders into the dev store. This makes E2E tests reproducible without manually clicking the Shopify admin.

**M3 — Treat every Odoo `fields_get` result as the source of truth, not the plan.**
When a phase adds a new Odoo write (e.g., `sale.order.action_confirm`), always call `fields_get` on the target model in the integration test before the first write, and assert that the expected fields exist. This catches version-specific field renames (e.g., `is_storable` vs `type='product'`) automatically instead of requiring a manual doc re-read.

**M4 — Structured demo script per phase instead of prose.**
Replace the "Demo:" narrative in each phase report template with a machine-runnable `scripts/demo/phase-N.ts` that prints JSON evidence. This means every demo is reproducible by the owner with one command and can be re-run after any change.

**M5 — Add a `make pre-pr` target that runs the pre-commit checklist before every phase merge.**
`make pre-pr`: lint → typecheck → unit → integration → `shopify-dev_validate` on changed operations → check that `docs/DECISIONS.md` has an entry for today's work → check that `docs/CHANGELOG.md` was updated → check that no `.env*` files were staged. Failure blocks the merge.

**M6 — Pin Odoo Docker images to minor versions, not just major.**
`odoo:16` resolves to the latest `16.x` patch, which changes over time. Pin to `odoo:16.0` (or the specific digest) in `docker-compose.yml` to ensure the CI environment is deterministic. Add a quarterly "bump Odoo patch" task alongside the Shopify API version bump.

**M7 — Add a `dry_run: true` mode to every bulk operation before first production run.**
§9 says every handler supports `dryRun`, but bulk operations (`bulkOperationRunQuery`/`RunMutation`) are explicitly excluded from dry-run in the current plan. Add a `BulkOperation.dryRun` field: when true, download the JSONL result and log what would be written without calling any mutation. This protects against accidentally bulk-updating 50,000 products in production during a first historical import.

**M8 — Log the Shopify cost throttle on every request.**
`extensions.cost.throttleStatus` is already noted in §9 backpressure. Add a structured log line `{cost: actualCost, available: currentlyAvailable, restoreRate}` on every Shopify GraphQL call in development and sampling mode in production. This makes it easy to identify which operations are consuming the most cost budget before hitting rate limits in a busy store.

**M9 — Track `assumed` items in `PARITY_MATRIX.md` as formal issues.**
Currently `assumed` rows in the matrix are prose. Create a `docs/ASSUMED_ITEMS.md` table: `ID | Capability | Why assumed | Verification method | Phase to verify | Status`. Treat each row as a task. This prevents `assumed` items from being forgotten and surfacing as surprises during App Store review.

**M10 — Add a "connector health" public status endpoint.**
`/health` (unauthenticated, no PII): returns `{status: 'ok'|'degraded'|'down', shopifyApi: 'ok'|'slow', queue: {depth, oldestJobAgeMs}, version: '...'}`. Used by uptime monitoring, the merchant's `/status` page in §12, and runbook automation. Implement in Phase 3 alongside the queue.

---

### 22.20 Summary checklist — apply before marking each phase done

Before merging any phase branch, confirm:

- [ ] All `VERIFY` items for this phase resolved and recorded in `docs/VERIFIED_FACTS.md`
- [ ] `docs/DECISIONS.md` has an entry for every deviation
- [ ] `docs/CHANGELOG.md` updated with every file changed
- [ ] `make pre-pr` exits 0 (§22.19 M5)
- [ ] Error codes added this phase registered in `docs/ERROR_CODES.md` (§22.14)
- [ ] `docs/PHASE_REPORT_N.md` written with demo output and known gaps
- [ ] No secrets, PII, or `.env*` files staged
- [ ] 🛑 Owner approval received

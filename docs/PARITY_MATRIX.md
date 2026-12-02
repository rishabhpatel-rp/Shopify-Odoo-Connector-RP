# Parity matrix (Phase 0, section 4)

Reference app **OdooSyncO – Odoo ERP Connector** (Techspawn, `apps.shopify.com/synco-odoo-connector`). Re-read public listing + public docs (`syncoconnector.com/docs`, `/#faq`) **2026-11-30**; capability pages re-read **2026-12-02**. 2–3 competitors checked. **No proprietary code/text/branding/assets copied.**

> **Current implementation status (audited 2026-12-02):** the `Status` column below is the **planned target**, not current parity. The code audit in section 7 shows most capabilities are **not runnable end-to-end**. Do not use this file as evidence of delivered parity.

**Source legend:** `listing` = reference public listing · `docs` = reference public docs/FAQ · `owner` = owner-provided material (H2; **none supplied**) · `assumed` = not confirmed.  
**Status:** `parity` (planned equal) · `planned` · `differentiator` (we exceed) · `assumed`. All rows map to sections 3/8/10 and a Phase; **nothing omitted**. Items without confirmation `assumed`; do not block. 

## 1. Reference capabilities (section 1.1) → module → phase
| Reference capability (source) | This app module | Phase | Status |
|---|---|---|---|
| Real-time sync orders, refunds, cancellations, products, variants, images, customers, contacts, addresses, fulfillment + tracking (listing) | Orders/Products/Customers/Fulfillment | 4,5,6 | parity |
| Paid Shopify orders → Odoo sale orders **and invoices** (listing) | Orders/Accounting O3+ | 5 | parity |
| Shopify refunds → Odoo **credit notes** (listing) | Refunds 10.7 | 6 | parity |
| Shopify payouts → Odoo **journal entries** (listing) | Payouts 10.8 | 6 | parity |
| Two-way stock sync; Odoo warehouse→Shopify location; multi-location; **expiry dates** (lots/expiry); **no overselling** (listing) | Inventory 10.4 | 5 | parity |
| Automatic tax, discount, price mapping; shipping lines; **multi-currency**; accounts receivable + general ledger (listing) | Mappings/Accounting | 5,6 | parity |
| **AI product mapping** (AI-suggested matches; review) (listing) | Product matching 10.3 | 4 | parity (optional LLM re-rank; deterministic scoring core; no auto-link w/o threshold+approval) |
| **Metafield & attribute sync, metaobjects** (listing) | Metafields 10.10 | 7 | parity |
| **Order rules** + **AI rule builder**; rule-based auto sync; **manual exports**; **batch**; delivery management (listing) | Rules/automation 9/X | 8 | parity (AI only translates NL→JSON; review; deterministic exec; **optional**) |
| **Sync logs with retry** (listing) | Observability X1 | 3 | parity |
| **Read-only first sync review** + AI checks before any write; onboarding (listing) | Audit mode X11 | 3,5 | parity (read-only; no-AI baseline; `assumed` re AI specifics) |
| **Import historical data** (all) (listing) | Imports X10 | 8 | parity |
| Companies (B2B), Markets, locales, translations, payment terms, product publications, metaobjects (listing data-access) | Advanced data | 7 | parity |
| No Odoo module required; **Odoo 16+; Odoo Online/Odoo.sh/self-hosted** (listing) | Odoo adapters; no required module | 2,9 | parity (**optional** companion module Phase 9) |
| Works w/ Shopify Admin; Languages **en, es, de, fr** (listing) | i18n X13 | 8 | parity |
| Tiers by merchant Shopify plan Basic/Grow/Advanced/Plus ~$15/$20–25/$25–30/$30–35, **identical features**, support diffs, **14-day trial** (listing; pricing in INR shown by store; re-verify) | Plans section 15 | 10 | parity; `assumed` exact amounts; **our suggested amounts** |
| Order processing, Delivery management, Batch processing, Order sync, Inventory management, Real-time sync, Multi-location, Expiry dates, Accounting&Finance, Accounts receivable, General ledger, Tax calculation, Multi-currency (listing feature list; source listing) | sections 8 | 4-7 | parity |
| `assumed` internals: exact sync triggers/ordering, mapping defaults, error messages, settings names (no H2 owner observation) | — | — | **assumed** |

## 2. Section 3 parity map (capability → module → phase) — re-affirmed
Orders→sale.order+invoice → Orders/Accounting → 5,6 · Refunds→credit notes/cancellations → Refunds → 6 · Payouts→journal → Payouts → 6 · Products/variants/images → Products → 4 · AI matching → Product matching → 4 · Metafields/attributes/metaobjects → Metafields → 7 · Two-way multi-location stock + expiry → Inventory → 5 · Customers/contacts/addresses → Customers → 5 · Fulfillment/tracking (incl partial, third-party) → Fulfillment → 5 · Tax/discount/price/shipping/multi-currency → Mappings → 5,6 · Order rules/AI/batch/manual → Rules → 8 · Sync logs+retry → Observability → 3 · Read-only first-sync → Audit → 3,5 · Historical import → Imports → 8 · Companies/B2B, Markets, locales, translations, publications, payment terms → Advanced data → 7 · en/es/de/fr → i18n → 8.

## 3. Differentiators (section 1.3) — we plan to EXCEED reference
Per-entity ownership + **field-level mapping** · conflict detection/resolution (`ConflictRecord`; master/newest/manual) · **dry-run every flow** · replay failed events · audit trail · **optional companion Odoo module** signed push (Phase 9) · **multi-store + multi-company** (Phase 10) · abandoned-checkout→CRM lead optional · B2B · CSV export · **public API + outgoing webhooks** · **no-oversell guard** · reconciliation/drift · rounding line · dead-letter + retry · per-record serialization · idempotency+loop prevention · read-only audit + **no-PII** · `E_*` error catalog · i18n-ready. 

## 4. Competitors (public listings 2026-11-30; NOT called; NOT scraped private; NOT copied)
**Webkul Odoo Connector** `apps.shopify.com/shopify-openerp-connector` ($35; Odoo V13–V20; sync products/customers/orders/fulfillment/payment; collections; payment mapping; multiple instances; CSV product mapping; 8h scheduler Odoo→Shopify; invoices/credit notes; `assumed`; note in *review* re needing a module on Odoo Online — **we will NOT require any module**). 
**TM Odoo Integration** `apps.shopify.com/odoo-integrator` ($35+; Odoo v16→v20; **JSON-2 REST API + XML-RPC**; two-way; historical import; rules; **abandoned cart→Odoo CRM**; auto invoice+payment; custom field mapping; invoices back). 
**OdooStream** `apps.shopify.com/odoostream-odoosync-utility` ($20; AI field mapping; bidirectional + conflict resolution; queue + flood protection; health dashboard + logs; import wizard; multi-store; multi-company). 
**Official Odoo** `apps.shopify.com/odoo` ($100; **Odoo.sh/on-prem only, not Odoo Online**; US/CA; multi-store→multi-company; `assumed`). 
**Competitor Odoo modules (not Shopify-store apps; not copied):** Emipro `shopify_ept`, Cybrosys `shopify_odoo_connector`, Techspawn Odoo-side `odoo_shopify_connector`, Webkul Odoo-side. 
**Reference itself** also NOT called; no proprietary endpoints; no OdooSyncO code/text/branding (rule 0.6).

## 5. Ownership defaults (section 9.2; our sync engine; parity+)
Products/variants/SKU/barcode/price → **Odoo master**; Inventory → **Odoo master** (reverse optional, two-way); Orders/payments/payouts → **Shopify master**; Fulfillment/tracking → **Odoo master**; Refunds/cancellations → **Shopify master**; Customers → **both** field rules; Collections/categories/metafields → configurable; Abandoned checkouts → Shopify→Odoo CRM. Config over code (rule 0.7).

## 6. Confidence
Section 1.1 capabilities sourced from listing re-read 2026-11-30 + public docs; tier amounts `assumed` (and shown in INR by store); internals `assumed` pending owner observation H2; **re-verify reference at launch** (section 20 risk). External API names verified docs/VERIFIED_FACTS.md; **GraphQL op names `shopify-dev_validate`-checked before use**; Odoo models `fields_get` at runtime.

## 7. Implementation audit (2026-12-02) — planned vs runnable

This section supersedes any “parity” reading of sections 1–2 until the listed blockers are fixed. Evidence is code + public docs only.

| Reference capability | Current repo behaviour | Runnable today? | Primary evidence |
|---|---|---|---|
| Real-time order create/update/cancel/fulfill | Every `orders/*` topic maps to `entityType: "order"`; handler always **creates a new `sale.order`** with no link lookup, update, cancel, or fulfillment path. `orders/updated`, `orders/cancelled`, and `orders/fulfilled` therefore duplicate orders instead of updating/cancelling/fulfilling. | No | `packages/sync/src/webhook-to-job.ts:7,13,20-26`; `packages/sync/src/webhook-to-payload.ts:148-156`; `packages/sync/src/handlers/orders.ts:159-191` |
| Paid order → sale order + invoice + payment | Happy-path creation exists, but no idempotency by order GID and no order write-back. Invoice fallback is a single aggregate line, not real order lines/taxes. | Partial (duplicates) | `packages/sync/src/handlers/orders.ts:111-137,187-244` |
| Refunds → credit notes / cancellations / restock | Webhook payload is passed **raw** to a handler typed for `lines`; `payload.lines.length` throws for Shopify `refunds/create`. No tax/gateway/transaction/picking shaping. | No | `packages/sync/src/webhook-to-payload.ts:9-16`; `packages/sync/src/handlers/refunds.ts:12-23,105` |
| Payouts → journal entries / reconciliation | No payout webhook exists in Shopify; poll is disabled by default and no scheduler/poller runs. Handler only aggregates net/fee/refund lines; no Shopify Payments API fetch or per-order settlement matching. | No | `packages/sync/src/settings.ts:120-126`; `packages/sync/src/handlers/payouts.ts:30-45,74-151`; `scripts/worker.ts:21-24` |
| Odoo delivery → Shopify fulfillment + tracking | Handler is Odoo→Shopify only and has no topic, poller, or manual enqueue path. It falls back to a fake `FulfillmentOrder/1` GID and checks only top-level `res.userErrors`, not `data.fulfillmentCreate.userErrors`. | No | `packages/sync/src/handlers/fulfillment.ts:143,159-164`; `packages/sync/src/webhook-to-job.ts:20-26`; `scripts/worker.ts:21-24` |
| Products/variants/images upsert both ways | Shopify→Odoo always creates `product.template` + variants (no lookup/update). Planned variant writes also re-create **all** variants once per planned variant. Deletes are mapped to the create handler. Odoo→Shopify `productSet` exists but mapping lacks description/barcode/weight/cost/tags/collections/SEO/metafields. | Partial / unsafe | `packages/sync/src/handlers/products.ts:97-140`; `packages/sync/src/mapping.ts:3-15,75-101`; `packages/sync/src/webhook-to-job.ts:6-7` |
| Two-way multi-location inventory, lots/expiry, no overselling | Shopify→Odoo searches quants by location only and overwrites **every quant at that location** with the same quantity; no product/inventory-item mapping. Odoo→Shopify requires pre-resolved inventory item + location and has no scheduled poll. Lots only write a nearest-expiry metafield. | No / unsafe | `packages/sync/src/handlers/inventory.ts:139-172`; `packages/sync/src/handlers/lots.ts:17-116` |
| Customers/contacts/addresses both ways | Only name/email/phone/company/customer_rank. No addresses, tags, tax exemptions, marketing consent, company contacts. Shopify→Odoo writes only by stored `odooId`; no email lookup. Deletes create partners. | Partial | `packages/sync/src/handlers/customers.ts:13-22,118-125`; `packages/sync/src/mapping.ts:25-33,113-125` |
| B2B companies, catalogs, price lists, payment terms, credit limits, draft orders, multi-company | Handler is disabled by default, has no topic or scheduler, and creates a bare `res.partner is_company` only. No company locations, catalogs, price lists, terms, credit, draft orders, or company routing. | No | `packages/sync/src/handlers/b2b.ts:4-11,62-66`; `packages/sync/src/settings.ts:139-144` |
| Metafields, metaobjects, attributes | Handlers exist but are unreachable (no topic/scheduler/manual enqueue); metafields write only `$app` namespace; no definition creation/type validation. | No | `app/app/sync-runtime.server.ts:31-34`; `scripts/worker.ts:21-24`; `packages/sync/src/handlers/metafields.ts` |
| AI product/tax/carrier/field mapping and NL order rules | No AI integration or rule executor in the audited routes; matching/rules/conflicts pages are read-only. Four mapping tabs only (tax/payment/shipping/location). | No | `app/app/routes/app.matching.tsx`; `app/app/routes/app.rules.tsx`; `app/app/routes/app.mappings.tsx` |
| Read-only first-sync audit + AI review before writes | Audit route creates `AuditRun` + `SyncJob{source:"manual"}`; worker ignores all non-webhook jobs and `drainSyncOnce` has no caller. Audit never executes. | No | `app/app/routes/app.audit.tsx:27-49`; `scripts/worker.ts:21-24`; `app/app/sync-runtime.server.ts:125-133` |
| Historical import, batch, manual export, retry | Imports page is read-only with no action; record sync and dead-letter retry only mutate `SyncJob` rows that the worker ignores; no enqueue. | No | `app/app/routes/app.imports.tsx:1-28`; `app/app/routes/app.records.tsx:44-80`; `app/app/routes/app.logs.tsx:52-66` |
| Multi-store, POS, Shopify Sidekick tools, Events | No per-store queues/config, POS routes, Sidekick extension, or Events API implementation found. | No | repo audit; no corresponding routes/scopes |
| Required scopes for the above | TOML scopes omit discounts, draft orders, returns, companies/catalogs, Shopify Payments, metaobject definitions, markets/translations, `read_all_orders`, order edits, etc. | No | `app/shopify.app.toml:8` |

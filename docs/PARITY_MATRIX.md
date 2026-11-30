# Parity matrix (Phase 0, section 4)

Reference app **OdooSyncO – Odoo ERP Connector** (Techspawn, `apps.shopify.com/synco-odoo-connector`). Re-read public listing + public docs (`syncoconnector.com/docs`, `/#faq`) **2026-11-30**. 2–3 competitors checked. **No proprietary code/text/branding/assets copied.** 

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

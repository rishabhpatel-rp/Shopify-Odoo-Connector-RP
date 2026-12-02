# Phase 7 Report — Advanced data 🛑

Phase: **7** (plan §11). Branch `phase/1-skeleton` (D-023). Date 2026-12-02.

## Delivered (offline + unit)

| Area | Status | Notes |
|---|---|---|
| Metafields | Done | `metafieldsSet` (validated); app namespace `$app`; Odoo field write path |
| Metaobjects | Done | `metaobjectUpsert` (validated); `$app:` type prefix |
| B2B companies | Done | `companies` query validated; **`requiresPlus` gate** (`E_PLUS_REQUIRED`) |
| Lots / expiry | Done | nearest `stock.lot.expiration_date` → metafield |
| CRM abandoned checkout | Done | `crm.lead` create/close; consent gate; token dedupe |
| Plus gating | Done | `@shopify-odoo/shopify-client` `plans.ts` (`isShopifyPlus`, `requiresPlus`) |
| `/app/connection` | Done | Test/save Odoo creds; encrypted `apiKeyEnc`; diagnostics banner |

## GraphQL validated (shopify-dev MCP, 2026-10)

- Shop plan `publicDisplayName` / `shopifyPlus`
- `metafieldsSet`, `metaobjectUpsert`, `companies`, payouts query

## Honest limitations list (AC)

- Live metafield/metaobject definitions via TOML not shipped yet (values path only).
- B2B requires Plus + `read_companies` scope (not in base SCOPES until enabled).
- Lots need Odoo `product_expiry`; module probe is capability note only.
- CRM needs `crm` module on Odoo; disabled by default.
- Bundles, POS, gift cards, translations, draft orders, channel publishing, pricelist↔market: **stubs not claimed** — deferred with reason: out of offline-unit scope this pass.
- `shopify app security-check` (§22.15 Phase 7): run when CLI auth available.

## Verdict

Phase-7 **core advanced handlers + Plus gate + connection UI** in place with unit tests. Full feature AC **not claimed**.
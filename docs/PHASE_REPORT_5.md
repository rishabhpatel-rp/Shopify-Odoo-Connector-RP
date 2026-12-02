# Phase 5 Report — Inventory, customers, orders, fulfillment (MVP) 🛑

Phase: **5 — MVP entity sync** (plan §11). Branch `phase/1-skeleton`.  
Date: 2026-12-02. Builds on Phase 4 handler pattern.

## What was built (offline skeleton)

| Handler | File | Highlights |
|---|---|---|
| Inventory | `handlers/inventory.ts` | `stock.quant` ↔ levels; `INVENTORY_COMPARE_GUARD_FIELD` (**VERIFY** live name) |
| Customers | `handlers/customers.ts` | `res.partner` ↔ customer; unmapped policy |
| Orders | `handlers/orders.ts` | `sale.order` + lines; tax/shipping placeholders; invoice path dry-run only |
| Fulfillment | `handlers/fulfillment.ts` | Odoo delivery → `fulfillmentCreateV2` input shape |

Shared: `handlers/types.ts` (`EntitySyncHandler`), `settings.ts` defaults, mock ports in `handlers/test-helpers.ts`.

## Tests (offline only)

| File | Tests |
|---|---|
| `inventory.test.ts` | 3 |
| `customers.test.ts` | 3 |
| `orders.test.ts` | 3 |
| `fulfillment.test.ts` | 3 |
| `handler-registry.test.ts` | 2 |

**Not run:** scripted E2E (paid order → Odoo invoice/payment → fulfillment with tracking), multi-location, tax/shipping mappings, live compare-guard field.

## Known gaps (honest)

- Odoo `action_create_invoices` / payment registration **logged only** until live Odoo (B-DOCKER).
- Inventory compare-guard field name placeholder `compareQuantity`.
- No `requiresPlus` gating wired yet.
- Phase 5 AC **not claimed** without Docker Odoo + dev store E2E.

## Verification

```bash
make verify   # 2026-12-02 — PASS (offline unit only)
```

## Verdict

Phase-5 **MVP handler skeletons** with mocked Shopify/Odoo ports are testable offline. **End-to-end MVP AC remains open.**
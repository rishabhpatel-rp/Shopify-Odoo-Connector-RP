# Phase 6 Report — Refunds, payouts, currency 🛑

Phase: **6** (plan §11). Branch `phase/1-skeleton` (D-023). Date 2026-12-02.

## Delivered (offline + unit)

| Area | Status | Notes |
|---|---|---|
| `handlers/refunds.ts` | Done | Credit note `account.move` `out_refund`; cancel-before-delivery; restock → `stock.return.picking` |
| `handlers/payouts.ts` | Done | Balanced journal from payout + fees/refunds; idempotent by payout GID; **off by default** (needs payments scopes) |
| `currency.ts` | Done | `shopify_order_rate` default (§22.5); `journalBalanced` helper |
| GraphQL (validated 2026-10) | Done | `shopifyPaymentsAccount.payouts` query |

## Tests

- `refunds.test.ts`, `payouts.test.ts`, `currency.test.ts`

## Honest gaps

- No live Shopify refunds/payouts E2E (needs install + `read_shopify_payments*` — protected / H3).
- Credit-note post + payment register against Docker Odoo not scripted in this chunk.
- Phase 6 full scenario AC **not claimed**.

## Verdict

Phase-6 **handler + currency core** landed with unit coverage. Live AC remains open.
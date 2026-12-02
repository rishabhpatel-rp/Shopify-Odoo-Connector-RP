# Phase 4 Report — Products, matching, collections 🛑

Phase: **4 — Products** (plan §11). Branch `phase/1-skeleton`.  
Date: 2026-12-02. Predecessor: Phase 3 sync engine (`JobRunner`, queue).

## What was built (offline skeleton)

| Area | Status | Notes |
|---|---|---|
| `packages/shopify-client/src/graphql.ts` | Done | `graphqlRequest`, `extractUserErrors`, HTTP/GQL/userError errors; pinned `2026-10` path |
| `packages/shopify-client/src/graphql.test.ts` | Done | Mocked `adminFetch`; **6** tests |
| `packages/sync/src/handlers/products.ts` | Skeleton | Odoo↔Shopify mapping via `mapping.ts`; `ownershipHash`; `dryRun`; `SHOPIFY_PRODUCT_OPTION_LIMIT` + overflow policy |
| `packages/sync/src/settings.ts` | Done | Directions, ownership, unmapped policy, product option-limit policy |
| `packages/sync/src/handler-registry.ts` | Done | `{ entityType, handle(ctx) }` dispatch (separate from Phase 3 hash `JobRunner`) |

## Tests (offline only)

- `graphql.test.ts` — **6**
- `handlers/products.test.ts` — **4**
- `handler-registry.test.ts` — **2** (shared with Phase 5 dispatch)

**Not run:** live `productSet` / bulk import, collections, image staged uploads, matching review queue, 5k-product perf AC.

## Known gaps (honest)

- GraphQL mutation strings in handlers are **stubs**; must pass `shopify-dev_validate` before live writes.
- Option/variant cap numbers marked **VERIFY** (`docs/VERIFIED_FACTS.md`).
- No live Shopify Admin API calls in CI.
- Phase 4 full AC (bulk import, zero-write re-run, matching queue) **not claimed**.

## Verification

```bash
make verify   # 2026-12-02 — lint + typecheck + 92 unit + 6 integration PASS
```

## Verdict

Phase-4 **handler + client skeleton** and unit tests are in place for offline development. **Live product sync AC remains open.** 🛑
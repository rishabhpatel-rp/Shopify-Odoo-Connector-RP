# Shopify API version policy (§22.3)

Pinned `SHOPIFY_API_VERSION = "2026-10"` in **one constant** `packages/shopify-client/src/api-version.ts`. GraphQL Admin only. Verified `docs/VERIFIED_FACTS.md`. 

**Verified (2026-11-30, shopify.dev/docs/api/usage/versioning):** quarterly release (1st day of quarter, 17:00 UTC); `YYYY-MM`; latest stable **`2026-10`**; supported **≥12 months**; ≥9-month overlap; `unstable` dev-only; `2027-01` RC; inaccessible version **falls forward** to oldest accessible stable; `X-Shopify-API-Version` reflects actual; always send explicit version; only last 4 stable have docs. 

## Bump schedule
Within **60 days** of each quarterly release (Jan/Apr/Jul/Oct). 

## Process
1. Bump constant. 
2. **`shopify-dev_validate` every GraphQL operation** (and `shopify app security-check`, CLI version check). 
3. Run **full test suite** (`make verify`, `make pre-pr`; contract fixtures per version). 
4. Update `docs/VERIFIED_FACTS.md`. 
5. Record `docs/DECISIONS.md` `D-016+`. 
6. **CI warns (not fails)** when pinned version >2 quarters old. 

## CI
`.github/workflows` + `make pre-pr`. (No deploy without owner.)

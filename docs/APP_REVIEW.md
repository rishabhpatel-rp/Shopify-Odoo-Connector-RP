# Public app review readiness (user requirements 1 & 3)

**Public App Store app. Totally free. No payment details required. No billing.** Goal: **no scope rejection from Shopify review** + perfectly coded. VERIFY Shopify's current review checklist at Phase 11 (`shopify-dev_search_docs_chunks` / app-security-checks; `shopify app security-check`...); this is the working checklist. 

## Free & no payment (requirement 1)
- **No app charges**; no `appSubscriptionCreate`, no `appPurchaseOneTimeCreate`, no `appUsageRecord`, no `read_own_subscription_contracts`; no `/billing` route; no trial-gating; no payment collection. **No Shopify payment-processing scope; app doesn't process payments itself.** Section 15 plan-tier pricing **overridden** (`docs/DECISIONS.md`). `docs/BLOCKERS.md` H4/H5 payment items N/A. 
- **Minimal scopes** (docs/SCOPES.md). 

## Scope rejection avoidance (requirement 3)
- Request only scopes used; add incrementally; no unused; verify each against `docs/VERIFIED_FACTS.md`. **No `read_collections`/`write_collections`.** 
- Protected customer data → **submit request (H3)** before using sensitive scopes; minimize stored data. Payouts → protected-data approval. 
- `read_all_orders` → approval. 

## Mandatory compliance (Phase 11; required for public apps)
- **`app/uninstalled`**: complete cleanup (remove webhooks, delete/encrypt-shred credentials, purge tenant data per retention). 
- **`customers/data_request`**, **`customers/redact`**, **`shop/redact`** mandatory; verify HMAC; 200; ≤30d; `shop/redact` 48h. 
- Verify HMAC on **raw body** constant-time; reject invalid (401); no secrets/PII logs; HTTPS only; CSP; rate limiting; SSRF protection on Odoo URL; session tokens; encrypted secrets. 

## Code quality (requirement 3 "perfectly coded")
- `make verify` green; strict TS; no `any` unjustified; no console secret logs; no proprietary copying; idempotent/loop-safe; tenant isolation tests; OWASP; dependency audit; secrets scan; **no scope creep**. 

## NOT pushing/committing (requirement 4)
No commit/push/deploy until owner asks. Branch `phase/N-name`. 

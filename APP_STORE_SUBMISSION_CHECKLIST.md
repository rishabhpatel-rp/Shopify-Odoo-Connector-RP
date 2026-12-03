# Shopify App Store submission checklist — Odoo Connector

**Created:** 2026-12-03  
**Status:** **NOT READY TO SUBMIT**  
**App:** Odoo Connector (`bv-odoo-connector` / `odoo-connector-482`)  
**Dev store checked live:** `rishabh-dev-store-mdqu0epm.myshopify.com`  
**Sources verified this session:**

| Source | URL / artifact | Date |
|--------|----------------|------|
| App Store requirements (full §1–5) | https://shopify.dev/docs/apps/launch/shopify-app-store/app-store-requirements | 2026-12-03 |
| Pass app review | https://shopify.dev/docs/apps/launch/app-store-review/pass-app-review | 2026-12-03 |
| Submit for review | https://shopify.dev/docs/apps/launch/app-store-review/submit-app-for-review | 2026-12-03 |
| Privacy requirements | https://shopify.dev/docs/apps/launch/privacy-requirements | 2026-12-03 |
| Protected customer data | https://shopify.dev/docs/apps/launch/protected-customer-data | 2026-12-03 |
| AI self-review requirements | https://shopify.dev/docs/apps/launch/app-store-review/app-store-ai-self-review-requirements | 2026-12-03 |
| Live embedded Admin | Playwright on `/apps/odoo-connector-482/app` | 2026-12-03 |
| Repo | `app/shopify.app.toml`, routes, `docs/BLOCKERS.md`, `docs/PARITY_MATRIX.md` | 2026-12-03 |

---

## Honest limit (read first)

**No checklist can give 100% certainty of App Store approval.** Shopify’s own docs state that local/self-review covers a **subset** of criteria; humans still review listing, demo, credentials, protected-data reasons, and live behavior. Completing **every** item below maximizes pass probability and is the definition of “submission-ready” for this project. Items marked **BLOCKER** must be green before submit.

---

## Live Admin evidence (2026-12-03)

Verified in the controlled Playwright tab (embedded Admin):

| Observation | Impact on review |
|-------------|------------------|
| App loads embedded; title **Odoo Connector**; badge **Connected** | Install/embed path works in preview |
| Odoo status **ok**; shop Basic plan | Core onboarding connection works |
| Setup: Connect Odoo **Done**; Map taxes **To do**; First-sync audit **To do**; Webhooks **Done** | Reviewer path incomplete until taxes + audit done |
| Sync health: **Failed last 24h = 7**; Pending = 0; Webhooks 24h = 8 | **Fails 2.1.1 / 2.1.2** if reviewer sees recurring errors |
| Recent errors: product `Missing odooTemplate or shopifyProduct for direction`; order `MVP order handler is shopify_to_odoo only` | Broken demo paths; listing must not claim bidirectional order sync |
| Linked records: order 4, product 1 | Partial sync exists |
| Dev Console shows `privacy_compliance_webhooks` | Compliance webhook config present |
| Tunnel URL `*.trycloudflare.com` (dev preview) | Not production TLS URL for listing |
| React hydration mismatch + HMR `app.conflicts` noise | Clean for production build before submit |
| Nav lists Connection, Settings, Mappings, Audit, Status, Records, Logs, Imports, Matching, Rules, Conflicts, Reports | Must all load without 404/500 |

**Live UI risk:** navigating Admin sidebar to **Connection** updated the URL to `/app/connection` while the iframe still showed **Dashboard** content in one capture. Before submit, verify every nav link renders the correct page (not a stuck/cached dashboard).

---

## Go / No-Go summary

| Area | Ready? |
|------|--------|
| Policy (§1) code posture | Mostly yes (free app, GraphQL, embedded) |
| Functionality (§2) — error-free + accurate sync | **No** — 7 failures visible; incomplete setup |
| Security (§3) — production HTTPS + scopes | **No** — localhost TOML; unused `write_companies` |
| Listing (§4) | **No** — privacy URL, assets, screencast, credentials missing |
| Protected customer data (H3) | **No** — OPEN; Level 2 needed for order/customer sync |
| Privacy / compliance webhooks | Code yes; live HMAC/redact not owner-signed |
| Category extensions (§5) | N/A (no theme/payment/checkout extensions) |

**Submit only when every BLOCKER checkbox below is `[x]`.**

---

## A. BLOCKERS — must fix before submit

### A1. Production hosting & TLS (§3.1.1) — BLOCKER

- [ ] Deploy app to stable public **HTTPS** host (not Cloudflare tunnel / localhost)
- [ ] Valid TLS cert (no browser warnings)
- [ ] Set `application_url` + `[auth].redirect_urls` in `app/shopify.app.toml` to production hosts (today: `https://localhost`)
- [ ] Set production `SHOPIFY_APP_URL`, Postgres, Redis, secrets via host env (not committed `.env`)
- [ ] `shopify app deploy` / Partner version release against production URLs
- [ ] Confirm embedded Admin loads from production URL after install

### A2. Protected customer data Level 2 (H3) — BLOCKER

Orders + customers require PCD (name, email, phone, address for ERP sync).

- [ ] Dev Dashboard → App → Settings → Access requests → **Protected customer data** → Manage
- [ ] Request **Customer data** + fields: **Name, Address, Email, Phone** with honest, minimal-use reasons
- [ ] Complete **Data protection details** (Level 1 + Level 2 requirements — see §E)
- [ ] Select distribution method **before** full App Store review submit
- [ ] Confirm live: `Order` / `Customer` GraphQL no longer `ACCESS_DENIED` / redacted for needed fields
- [ ] Confirm live: `ORDERS_*` / `customers/*` webhook registration succeeds
- [ ] Do **not** submit App Store review while PCD request is incomplete (Shopify: PCD apply during review is restricted)

### A3. Finished product — no critical/minor review blockers (§2.1.1, §2.1.2, pass-app-review “App Testing”) — BLOCKER

- [ ] Clear or resolve Dashboard **Failed last 24h** so reviewer sees a healthy queue (target: 0 unexplained failures)
- [ ] Fix manual sync errors:
  - [ ] Product: `Missing odooTemplate or shopifyProduct for direction`
  - [ ] Order: `MVP order handler is shopify_to_odoo only` — either implement reverse path or remove UI that allows invalid direction
- [ ] Complete setup checklist on demo store: **Map taxes** + **Run first-sync audit**
- [ ] Every nav route loads correct page (Dashboard, Connection, Settings, Mappings, Audit, Status, Records, Logs, Imports, Matching, Rules, Conflicts, Reports) — no blank, no 404/500, no wrong page
- [ ] `make verify` green (currently **fails** lint: unused `redirect` / `tab` in `app/app/routes/app.mappings.tsx`)
- [ ] Production build (not Vite HMR): no hydration mismatch as a user-visible break
- [ ] Fresh install → OAuth → land on working UI
- [ ] Uninstall → reinstall → OAuth again → UI works (§2.3.4)

### A4. Accurate sync for claimed features (§2.1.4 + §1.1.4) — BLOCKER

Reviewer will test what the listing promises.

- [ ] Define **v1 listing feature set** = only flows you can demo end-to-end on the review Odoo
- [ ] Rewrite listing + README so they do **not** overclaim Synco parity / “production-grade everything”
- [ ] Demo path documented and green (minimum recommended for ERP connector):
  1. Connect Odoo (test + save)
  2. Map tax (and location if needed)
  3. Sync product Shopify→Odoo (or Odoo→Shopify — pick one that works)
  4. Create paid order → Odoo sale order (+ invoice if claimed)
  5. Inventory quantity consistent on both sides if claimed
  6. Customer create/update if claimed
  7. Fulfillment/tracking if claimed
  8. Logs show success (not error spam)
- [ ] Hide or clearly gate unfinished pages (Matching/Rules/Conflicts/Imports/B2B/payouts) if not demoable — **do not leave broken CTAs**

### A5. Scopes — only what you use (§3.2 + Partner justification) — BLOCKER

Current TOML includes `write_companies` with **no** `companyCreate` / company write API usage in codebase.

- [ ] Remove `write_companies` from `app/shopify.app.toml` **or** implement real Shopify company writes
- [ ] Keep `read_companies` only if B2B demo is in listing **and** Plus-gated UX is clear; else move to optional scopes or remove until shipped
- [ ] Re-audit every scope in TOML against code (`docs/SCOPES.md`):
  - used in shipped feature → keep
  - unused → remove
- [ ] Do **not** add `read_all_orders` / payouts scopes until feature + approval exist
- [ ] Prepare written justification text for each remaining scope (Partner may ask)

### A6. Privacy policy URL + listing completeness (§4 + privacy requirements) — BLOCKER

- [ ] Publish privacy policy URL (HTTPS) covering Shopify API data, Odoo credentials, customer PII sync, retention, subprocessors, contact address
- [ ] Link privacy policy on App Store listing
- [ ] Support email / contact on listing
- [ ] Emergency developer contact in Partner account (§4.5.6)
- [ ] App icon + screenshots (unique; show real UI; no Shopify trademark misuse; no pricing in images) (§4.4)
- [ ] App name consistent TOML ↔ listing (§4.1); **do not** put “Shopify” in the name
- [ ] Pricing: mark **Free** accurately; no pricing in images/subtitle (§4.2)
- [ ] Languages: only list languages fully supported in Admin UI (en/es/de/fr only if verified) (§4.3.2)
- [ ] No stats / “best” / “only” / fake testimonials (§4.3.3–4.3.7)
- [ ] Tags accurate (ERP / order management / inventory — match real features) (§4.3.5)
- [ ] Geographic / Plus / Online Store requirements indicated if needed (§4.3.1, §4.3.8)

### A7. Reviewer testing package (§4.5.3–4.5.5) — BLOCKER

- [ ] English (or subtitled) **screencast**: install → connect Odoo → map → sync core entities → show success in Logs
- [ ] **Odoo test credentials** that work without 2FA/OTP/SSO (dedicated review account)
- [ ] Written testing instructions: URLs, which Odoo DB, which buttons to click, expected results
- [ ] Credentials remain valid after publish
- [ ] Seeded demo data on review Odoo (CoA/journals if invoicing claimed)

### A8. Mandatory compliance webhooks (submit checklist) — BLOCKER if broken live

Code exists (`webhooks.compliance.tsx`, `webhooks.app.uninstalled.tsx`, TOML `compliance_topics`). Still required live:

- [ ] Production URLs for `customers/data_request`, `customers/redact`, `shop/redact`, `app/uninstalled`
- [ ] Invalid HMAC → **401**
- [ ] Valid HMAC → **2xx** quickly
- [ ] Redact/data-request actions complete within Shopify timelines (≤30d; shop/redact ~48h)
- [ ] Uninstall deletes sessions + encrypted Odoo credentials + shop-scoped data
- [ ] Document process for `customers/data_request` (even if “we store no raw PII beyond EntityLinks”)

---

## B. Policy checklist (§1) — verify before submit

| ID | Requirement | Our status | Action |
|----|-------------|------------|--------|
| 1.1.1 | Session tokens | Pass (code + live embed) | Keep `authenticate.admin`; no cookie/localStorage auth |
| 1.1.2 | Shopify checkout | Pass | Do not add offsite checkout |
| 1.1.3 | Theme Store | Pass | No theme install |
| 1.1.4 | Factual info | **Fail until listing fixed** | Align listing with demoable features |
| 1.1.5 | Unique apps | Needs human | Don’t clone/reskin another app’s listing |
| 1.1.6 | No marketplace | Pass | — |
| 1.1.7 | Payments apps | N/A | — |
| 1.1.8 | No 3rd-party POS | Pass (Odoo ERP OK) | Don’t market as Square/etc connector |
| 1.1.9–1.1.10 | Cart/shipping | Pass | — |
| 1.1.11 | Browser extensions optional | Pass | None |
| 1.1.12 | Web-based | Pass | Embedded web app |
| 1.1.13–1.1.16 | Product copy / agencies / refunds / lending | Pass | — |
| 1.2.1–1.2.3 | Billing | Pass if truly free | Never charge off-platform; if later paid → Shopify Billing only |
| 1.3.1 | No review incentives | Needs process | Never pay/incentivize reviews |

---

## C. Functionality checklist (§2)

| ID | Requirement | Our status | Action |
|----|-------------|------------|--------|
| 2.1.1 | No critical errors | **Fail live** | Clear 7 failures; fix sync/UI bugs |
| 2.1.2 | No minor errors | **Fail live** | Same + nav/page correctness |
| 2.1.3 | Interactive UI | Pass live | Keep Polaris/App Home usable |
| 2.1.4 | Accurate sync | Partial | Only claim what demos clean |
| 2.2.1 | Shopify APIs | Pass | — |
| 2.2.2 | Embedded consistency | Pass | Keep Odoo setup **inside** Admin |
| 2.2.3 | Latest App Bridge | Pass (`AppProvider` + app-bridge-react 4.x) | Optional: put `app-bridge.js` first in `<head>` for strict compliance |
| 2.2.4 | GraphQL Admin only | Pass | No REST Admin |
| 2.2.5–2.2.9 | Admin/Sidekick extensions | N/A | No extensions today |
| 2.3.1 | Install from Shopify surface | Pass | No myshopify URL form for install |
| 2.3.2–2.3.4 | OAuth install/reinstall | Pass (code); retest on prod | Fresh + reinstall tests |

---

## D. Security checklist (§3)

| ID | Requirement | Our status | Action |
|----|-------------|------------|--------|
| 3.1.1 | Valid TLS | **Fail** (localhost / tunnel) | A1 |
| 3.1.2 | Expiring offline tokens | Pass (`expiringOfflineAccessTokens: true`) | Keep enabled |
| 3.2.1–3.2.5 | Restricted scopes | Pass (not requested) | Don’t add casually |
| 3.2 general | Necessary scopes only | **Fail** (`write_companies` unused) | A5 |

Also (project / OWASP — reviewers & PCD reviewers care):

- [ ] Secrets never in git; rotate any leaked keys
- [ ] Odoo credentials encrypted at rest (`encryptOdooCredentials`)
- [ ] SSRF protection remains on for production Odoo URLs
- [ ] No PII in application logs
- [ ] `docs/SECURITY.md` signed off (today: DRAFT)

---

## E. Protected customer data — Level 1 + Level 2 evidence pack

You need Level **2** (name/email/phone/address for customers/orders).

### Level 1

- [ ] Minimize fields synced (document field list)
- [ ] Privacy policy states what/why
- [ ] Processing limited to sync purposes
- [ ] Consent / opt-out: document N/A or how merchant/customer rights are handled
- [ ] DPA / privacy agreement with merchants
- [ ] Retention periods + purge (`shop/redact`, `customers/redact`, job retention settings)
- [ ] Encrypt in transit (TLS) + at rest (DB + credential envelopes)

### Level 2

- [ ] Encrypted backups
- [ ] Test vs production data separated
- [ ] Data loss prevention strategy (documented)
- [ ] Staff access limited + strong passwords
- [ ] Access logs for protected data
- [ ] Security incident response policy

Keep evidence ready for possible **data protection review**.

---

## F. Listing content draft rules (copy/paste guardrails)

**Allowed v1 claims (only after A4 demo green):** e.g. “Connect Odoo from Shopify Admin”, “Sync products / inventory / orders / customers as configured”, “Sync logs and retries”, “Mandatory privacy webhooks”, “Free”.

**Forbidden until shipped + demoable:** AI product mapping, AI rule builder, full Synco parity, payouts→journal, lots/expiry, full B2B catalogs, “no overselling” guarantees, stats, “best/only”, competitor brand names, “Shopify” in app name.

**Pricing:** Free (D-011). Put only in Pricing details.

---

## G. Pre-submit dry run (owner runbook)

1. [ ] Production deploy + TOML URLs updated  
2. [ ] PCD approved on review-capable store  
3. [ ] Fresh install on clean development store  
4. [ ] Follow your own testing instructions using **only** the Odoo credentials you will give Shopify  
5. [ ] Screencast matches those instructions  
6. [ ] `make verify` green  
7. [ ] Partner automated checks pass  
8. [ ] AI self-review re-run (`shopify` skill / app-store-review) — zero ❌  
9. [ ] Submit; monitor Partner email for revision requests  

**Cooldown risk:** repeated failed submissions can trigger App Store submission cooldowns (see submit-app-for-review docs). Do not submit early.

---

## H. Category-specific (§5)

| Group | Applies? | Action |
|-------|----------|--------|
| 5.1 Theme | No | Don’t add theme Asset API hacks |
| 5.2–5.3 Payments | No | — |
| 5.4 Purchase options | No | — |
| 5.5 Product sourcing | No | We’re ERP sync, not dropship marketplace |
| 5.6–5.8 Checkout / post-purchase | No | — |
| 5.7 Sales channel | No | Submit as **regular app** (§4.5.2) |
| 5.9–5.10 Mobile / donation | No | — |

---

## I. What already looks good (keep)

- Embedded React Router 7 + `@shopify/shopify-app-react-router` + App Bridge 4  
- GraphQL Admin API `2026-10` only  
- Free / no Billing API (D-011)  
- Compliance webhooks + uninstall cleanup implemented in code  
- Odoo connection UI (test/save/re-test)  
- SSRF guards on Odoo URLs  
- Expiring offline access tokens enabled  
- Privacy compliance webhook entry visible in Dev Console  

---

## J. Recommended work order (minimize rejection loops)

1. Fix lint + sync errors + nav/page correctness (A3)  
2. Trim scopes (A5)  
3. Production host + TOML URLs (A1)  
4. PCD Level 2 request + evidence pack (A2, E)  
5. Lock listing feature set to demoable flows (A4, F)  
6. Privacy policy + listing assets (A6)  
7. Screencast + Odoo review credentials (A7)  
8. Live compliance webhook + install/reinstall tests (A8, G)  
9. Submit  

---

## K. Sign-off

| Role | Name | Date | Notes |
|------|------|------|-------|
| Engineering | | | All BLOCKERS checked |
| Security / privacy | | | SECURITY.md + PCD Level 2 |
| Product / listing | | | Listing = demoable only |
| Owner submit | | | Partner form + credentials |

---

*This file is the project’s submission gate. Re-verify against live Shopify docs before each submit; policies can change.*

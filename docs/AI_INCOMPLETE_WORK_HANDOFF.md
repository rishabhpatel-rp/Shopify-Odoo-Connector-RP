# AI Incomplete Work Handoff — Odoo Connector

**Created:** 2026-12-03  
**Purpose:** Exhaustive, evidence-backed instruction set so another AI (or human) can finish incomplete work without guessing.  
**Verdict:** **NOT App Store ready.** Core sync spine largely exists; critical live bugs, human blockers, listing/PCD/hosting gaps remain.  
**Constraint:** No commit / push / deploy unless the owner explicitly asks. Run `make verify` after code changes. Use MCPs (`shopify-dev`, Playwright, context7) — never invent Shopify GraphQL or Odoo fields.

---

## 0. How to use this document

1. Read this file fully before writing code.
2. Re-verify anything marked **VERIFY** with tools in *this* session (do not trust prior chat memory alone).
3. Prefer fixing **root cause** at the source file named below — no fallback chains that mask missing data.
4. After each material change: `make verify` must stay green.
5. Cross-reference sources (do not treat checkbox lists in Synco plan as truth — many A–D items are **done in code** but checkboxes were never flipped):

| Source | Path |
|--------|------|
| Synco execution plan | `docs/SYNCO_PARITY_EXECUTION_PLAN.md` |
| Master Plan V3 | `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md` |
| Parity matrix (honest status) | `docs/PARITY_MATRIX.md` |
| Human blockers | `docs/BLOCKERS.md` |
| Scopes | `docs/SCOPES.md` |
| App Store checklist | `APP_STORE_SUBMISSION_CHECKLIST.md` (repo root) |
| UX plan | `docs/UX_UI_IMPROVEMENT_PLAN.md` |
| Verified API facts | `docs/VERIFIED_FACTS.md` |
| Decisions (free app D-011) | `docs/DECISIONS.md` |

---

## 1. Verification performed for this handoff (2026-12-03)

### 1.1 Commands / tools run

| Check | Result | Evidence |
|-------|--------|----------|
| `make verify` | **PASS** | 60 unit files, **329** tests; integration **6** tests |
| Live embedded Admin (Playwright) | App loads | Store `rishabh-dev-store-mdqu0epm`; app handle `odoo-connector-482` |
| `app/shopify.app.toml` | Read | `application_url = "https://localhost"`; scopes include `write_companies` |
| NAV in `app/app/routes/app.tsx` | Read | Missing Audit / Conflicts / Reports |
| `app.records.tsx` direction logic | Read | Orders → `shopify_to_odoo`; **all other entities** → `odoo_to_shopify` |
| `hydratePayload` | Read | Only hydrates **product** for `odoo_to_shopify`; no Shopify Admin hydrate for `shopify_to_odoo` |
| Product/order handlers | Read | Exact error strings match live Dashboard |
| Webhook enqueue path | Read | Still `enqueueSyncWebhook` → `enqueueWebhookJob` (not `enqueueSyncJob`) |
| Customers handler | Read | `partnerFromShopify` = name/email/phone/company only — **no addresses** |
| Mappings tabs | Read | tax, payment, shipping, location, journal, pricelist — **no custom-fields tab** |
| B2B handler | Read | Shopify→Odoo partner upsert; **no** `companyCreate` Shopify write |

### 1.2 Live Admin snapshot (Dashboard `/app`) — 2026-12-03 ~18:34 IST

| Observation | Value | Why it matters |
|-------------|-------|----------------|
| Badge | Connected | Odoo connection works |
| Shopify line | Rishabh-Dev-Store (`rishabh-dev-store-mdqu0epm.myshopify.com`) | Correct shop |
| Odoo | Connected | — |
| Plan | Basic | Not Plus → B2B must stay gated |
| Worker | **Stopped** | Manual/queue jobs may not drain until worker runs |
| Setup: Connect Odoo | Done | — |
| Setup: Run first-sync audit | **To do** | Link → `/app/audit` |
| Setup: Map taxes | **To do** | Tax mappings count = **0** |
| Setup: Verify webhooks | Done | — |
| Pending jobs | 0 | — |
| Failed last 24h | **7** | App Store §2.1.1 / 2.1.2 fail risk |
| Webhooks last 24h | 8 | Receiving |
| Tax mappings | 0 | — |
| Audit runs | 0 | — |
| Linked records | order **4**, product **1** | Partial sync |
| Recent errors (product) | `Missing odooTemplate or shopifyProduct for direction` | Manual product sync broken |
| Recent errors (order) | `MVP order handler is shopify_to_odoo only` | Manual order sync wrong direction / payload |
| Shopify Admin nav (Apps → Odoo Connector) | Connection, Settings, Mappings, Status, Records, Logs + “View more” | App Bridge nav subset; Audit/Conflicts/Reports not in `NAV` array |
| Dev Console | `privacy_compliance_webhooks` present | Compliance topic registered in preview |

**Honest limit:** Live Admin proves embedded UI + connection + error spam. It does **not** prove PCD approval, production TLS, or full Synco parity.

---

## 2. Executive scorecard (incomplete counts)

Use these as planning numbers; exact task IDs are in §4–§7.

| Plan / area | Approx. incomplete / partial items | Notes |
|-------------|--------------------------------------|-------|
| Synco Waves A–F (actionable gaps) | **~35–45** | Many Synco markdown `[ ]` are stale (code done). Count **real gaps** below, not unchecked boxes. |
| Master Plan V3 (phases 10–12 + §22 + listing) | **~25–35** open / human | Phases 0–9 largely coded; 10–12 + human H3–H8 open |
| App Store unique blockers (A1–A8) | **8 blockers** | See `APP_STORE_SUBMISSION_CHECKLIST.md` |
| UX_UI plan | Multiple pages still need 966px / empty-state polish | Follow `docs/UX_UI_IMPROVEMENT_PLAN.md` |
| `make verify` | Green | Do not regress |

**App Store submit:** **NO** until every A1–A8 blocker is green.

---

## 3. Critical live bugs — fix FIRST (code, high priority)

These are proven by live Dashboard errors + source inspection. Fix before feature work or listing claims.

### BUG-1 — Records manual product sync → `Missing odooTemplate or shopifyProduct for direction`

**Symptom (live):**  
`manual product gid://shopify/Product/15545119572195 failed: handler product failed: Missing odooTemplate or shopifyProduct for direction`

**Root cause (verified):**

1. `app/app/routes/app.records.tsx` lines ~54–61 / ~93–95 force:
   - `order` → `direction = "shopify_to_odoo"`
   - **everything else** (including `product`) → `direction = "odoo_to_shopify"`
2. Payload is minimal: `{ direction, shopifyGid, odooId }` — no `shopifyProduct` / `odooTemplate`.
3. `hydratePayload` in `app/app/sync-runtime.server.ts` (~154–178) only hydrates when:
   - `entityType === "product"` AND
   - missing `odooTemplate` AND
   - direction is `odoo_to_shopify` or `bidirectional`
   - then fetches Odoo `product.template` by `odooId`
4. If Odoo id missing, decrypt/connect fails, or searchRead empty → hydration no-ops → `productHandler` plans zero writes → error at `packages/sync/src/handlers/products.ts` ~249.

**Also missing:** No hydration path that fetches Shopify Admin product GraphQL when direction is `shopify_to_odoo` (which is the natural direction when the merchant clicks Sync on a Shopify-linked product).

**Fix location (source):**

| Step | File | What to do |
|------|------|------------|
| 1 | `app/app/routes/app.records.tsx` | Choose direction from settings / entity capability, **not** “order vs not-order”. For products with Shopify GID prefer `shopify_to_odoo` unless settings say otherwise. |
| 2 | `app/app/sync-runtime.server.ts` `hydratePayload` | Add `shopify_to_odoo` branch: Admin GraphQL product query by GID → `shopifyProduct` view. Keep Odoo hydrate for reverse. Fail loudly with `E_*` if neither side can hydrate. |
| 3 | `packages/sync/src/handlers/products.ts` | Keep strict error, but ensure callers never reach it with empty payload after hydrate. |
| 4 | Tests | Unit: hydrate with mock Odoo + mock Shopify; records action direction matrix. |

**Acceptance:**

- [ ] Click Sync on product in `/app/records` → SyncJob `completed`, no Dashboard error.
- [ ] Second sync does not duplicate Odoo template (existing D1 behavior).
- [ ] `make verify` green.
- [ ] Failed last 24h decreases after clearing old errors (or document that old rows age out).

**Verification:** Playwright on Records → Sync one product → Logs success; Dashboard Recent errors empty for that GID.

---

### BUG-2 — Records / manual order sync → `MVP order handler is shopify_to_odoo only`

**Symptom (live):**  
`manual order gid://shopify/Order/9000000000006 failed: handler order failed: MVP order handler is shopify_to_odoo only`

**Root cause (verified):**

- `packages/sync/src/handlers/orders.ts` ~217–218 rejects any `payload.direction !== "shopify_to_odoo"`.
- Records currently sets orders to `shopify_to_odoo`, so **new** enqueues from current code should pass the guard **if** `payload.direction` is preserved through dispatch.
- Failures still appear because: (a) older jobs / other UI paths enqueue wrong direction; (b) hydrate/dispatch may not pass `body.direction` into handler payload; (c) “Queue full sync” / imports / matching may use different direction; (d) test GIDs without Shopify payload.

**AI must VERIFY before coding:**

1. Trace `dispatchSyncJobBody` → how `payload.direction` is set from `body.direction` vs `body.payload.direction`.
2. Grep all `enqueueSyncJob` call sites for `entityType: "order"` and inspect `direction`.
3. Confirm whether Worker was Stopped when errors occurred (Dashboard showed Worker **Stopped**).

**Fix location:**

| Step | File | What to do |
|------|------|------------|
| 1 | All order enqueue sites | Force `direction: "shopify_to_odoo"` until reverse orders exist; disable UI that offers reverse. |
| 2 | `dispatchSyncJobBody` / hydrate | Ensure handler receives `payload.direction === "shopify_to_odoo"` for manual order jobs; hydrate Shopify order payload (or webhook-shaped raw) before handler. |
| 3 | `orders.ts` | Keep MVP guard **or** implement reverse — do not silently accept wrong direction. |
| 4 | Records UI | Do not offer Sync that will hard-fail; show banner if reverse unsupported. |

**Acceptance:**

- [ ] Manual sync on a real paid order EntityLink completes shopify→Odoo without that error string.
- [ ] UI cannot enqueue `odoo_to_shopify` for orders until reverse is implemented.
- [ ] Unit test covers guard + happy path.

---

### BUG-3 — App nav incomplete vs existing routes

**Verified:** Routes exist for `app.audit.tsx`, `app.conflicts.tsx`, `app.reports.tsx`, `app.reports.csv.tsx`, but `NAV` in `app/app/routes/app.tsx` only lists:

```
Dashboard, Connection, Settings, Mappings, Status, Records, Logs, Imports, Matching, Rules
```

**Missing from NAV:** Audit, Conflicts, Reports (Synco F4 IA also expects Audit under Setup; Conflicts under Advanced).

**Live Admin left nav** showed Connection/Settings/Mappings/Status/Records/Logs (+ View more) — Audit reachable only via Dashboard checklist link `/app/audit`.

**Fix:**

1. Add to `NAV` (and i18n keys in `app/app/i18n*`):
   - `nav.audit` → `/app/audit`
   - `nav.conflicts` → `/app/conflicts`
   - `nav.reports` → `/app/reports`
2. Order per Synco F4: Setup (Home, Connection, Settings, Mappings, Audit) → Sync (Status, Records, Logs, Imports) → Advanced (Matching, Rules, Conflicts) → Reports.
3. Playwright: click each nav item; confirm correct page title (not stuck Dashboard).

**Note:** Shopify Admin “Apps” sidebar may truncate; in-app `s-app-nav` is the source of truth.

---

### BUG-4 — Dual webhook enqueue path (Synco A2.2 residual)

**Verified:**

| Path | Function | File |
|------|----------|------|
| Manual / UI | `enqueueSyncJob` | `app/app/persistence.server.ts` |
| Shopify webhooks | `enqueueSyncWebhook` → `enqueueWebhookJob` | `app/app/webhooks.runtime.server.ts` → `packages/sync/src/job-dispatch.ts` |

Dispatch side **is** unified (`dispatchWebhookJob` → `dispatchSyncJobBody`). Enqueue side is **not**.

**Fix intent (A2.2):**

- Prefer one helper that: dedupes → records SyncJob → enqueues queue body with `source: "webhook"|"manual"|"schedule"`.
- Refactor `enqueueSyncWebhook` to call shared logic used by `enqueueSyncJob` (or have webhook path call `enqueueSyncJob` after `webhookToJobBody`).
- Keep HMAC + postgres dedupe.
- Tests: webhook enqueue asserts same queue body shape as manual (except source/topic/webhookId).

**Do not** break compliance / uninstall routes.

---

### BUG-5 — Worker Stopped on live Dashboard

**Live:** Worker badge = **Stopped**.

**Impact:** Jobs may enqueue but not complete; Failed count may grow; audit/manual sync appear broken.

**AI actions:**

1. Document how to run worker: `npx tsx scripts/worker.ts` / Makefile `worker` target (see Synco §6).
2. Ensure `shopify app dev` docs / `docs/F5_BROWSER_MCP_ADMIN_SETUP.md` tell owner to run worker + Redis.
3. Optionally surface “Start worker” guidance on Dashboard when heartbeat missing (`WorkerHeartbeat` / Redis key per F3).

**Not an App Store code blocker alone**, but makes demo/review fail.

---

## 4. Synco parity — real incomplete work (by wave)

> **Important:** `docs/SYNCO_PARITY_EXECUTION_PLAN.md` still shows `[ ]` for A1–D3 etc. Much of A–D is **implemented and live-proven** (see `docs/PARITY_MATRIX.md`, `docs/BATCH1_LIVE_MVP_PROOF.md`, CHANGELOG). Treat unchecked boxes as **documentation debt**. Below = **actual remaining work**.

### Wave A — mostly DONE; residuals

| ID | Status | Remaining work |
|----|--------|----------------|
| A1 dispatchSyncJobBody | DONE in code | Flip checkboxes in Synco plan; keep tests green |
| A2 enqueueSyncJob | DONE for UI | **A2.2 residual:** unify webhook enqueue (§3 BUG-4) |
| A3 dispatchSyncJobPersisted | DONE | Harden hydrate for all entity types (BUG-1/2) |
| A4 records/logs/audit enqueue | DONE | Fix direction/hydrate bugs; run live audit once (setup still “To do”) |
| Docs | Partial | Update Synco checkboxes + PARITY_MATRIX when audit run completes live |

**AI task — docs hygiene (optional but reduces confusion):**

- Mark A1–A4 `[x]` in Synco plan with file evidence, **except** leave A2.2 open until enqueue unified.

---

### Wave B — largely DONE (orders)

| Capability | Status | Residual |
|------------|--------|----------|
| Topic → operation | Done | — |
| EntityLink upsert / no duplicate SO | Live-proven Batch 1 | — |
| Cancel path | Done | — |
| Invoice/payment idempotent | Live Batch 1 | Re-verify after CoA bootstrap |
| Live Shopify `ORDERS_*` webhooks | **BLOCKED-HUMAN H3** | See §8 |

**AI work:** None for B core unless BUG-2 reveals payload adapter gap. Do not claim live Shopify order webhooks until PCD approved.

---

### Wave C — residuals

| ID | Status | AI must do |
|----|--------|------------|
| C1 refunds → credit notes | Code + fixtures; **live `action_post` not fully verified** on every Odoo | With Docker Odoo + sale journal: post one live refund; record in VERIFIED_FACTS |
| C2 fulfillment poller | Code + `make poll-fulfillment`; wired in worker | Live: done picking → Shopify FO fulfillment + tracking; Browser/Admin proof |
| C3 payouts | Poller + dry-run; **scopes MISSING** | Owner must approve payouts scopes + PCD; then add scopes to TOML **only after** feature is listing-claimed; live post one payout journal |

**Do not** add `read_shopify_payments*` to TOML until owner says payouts are in v1 listing.

---

### Wave D — residuals

| ID | Status | AI must do |
|----|--------|------------|
| D1 products both ways | shopify→odoo strong; odoo→shopify + field map **partial** | Expand field map (description, barcode, weight, cost, tags, SEO, images) with tests; fix BUG-1 first |
| D2 inventory | shopify→odoo live multi-version; lots/expiry + scheduled reconcile **partial** | Inventory poller script completeness; lots/expiry honestly gated |
| D3 customers | email match + delete archive live; **addresses missing** | See TASK-D3-ADDR below |

#### TASK-D3-ADDR — Customer address mapping (explicit)

**Files:**

- `packages/sync/src/handlers/customers.ts` — `partnerFromShopify` (~15–24) lacks street/city/zip/country/state child contacts
- Mapping helpers in `packages/sync/src/mapping.ts` (verify `ShopifyCustomerView` shape)
- `packages/sync/src/webhook-to-payload.ts` — ensure addresses from webhook/GraphQL reach view
- Tests: `packages/sync/src/handlers/customers-d3.test.ts` (extend)

**Implement:**

1. Map default address → `res.partner` street, street2, city, zip, state_id, country_id (resolve via `res.country` / `res.country.state` — use `fields_get` / Docker, do not invent fields).
2. Optional: extra addresses as `type=delivery` child partners (`parent_id`).
3. Tags / VAT only if settings + verified fields.
4. Unit tests: address present → Odoo write vals include street; delete still never creates.

**Blocked:** Full live Shopify customer webhooks need **H3 PCD**.

---

### Wave E — partial

| ID | Status | AI must do |
|----|--------|------------|
| E1 mappings completeness | 6 tabs CRUD exist | Add **custom field mapping** tab if still required by plan; ensure handlers **consume** journal/pricelist mappings (not only persist UI) |
| E2 rules | UI exists | Verify rule evaluate path on live sync; empty-state UX |
| E3 matching | score + UI | Live run matching job; auto-link only with threshold setting |
| E4 metafields/metaobjects | TOML `$app` + scopes | Reconcile job; merchant-visible values; `make reconcile-metafields` |
| E5 B2B | Plus-gated handler; Shopify→Odoo | **Scope issue:** `write_companies` in TOML but no Shopify `companyCreate` — remove scope **or** implement write. Catalogs/price lists/terms/credit/draft orders still incomplete per PARITY_MATRIX |
| E6 historical import | ImportRun + UI | `read_all_orders` not in TOML (correct until approval); resumable import live test |
| E7 conflicts | Route exists | Hash mismatch detect + resolve rewrite; add to NAV |
| E8 i18n | en + keys | Verify es/de/fr completeness before listing those languages |

#### TASK-E5-SCOPE — `write_companies` unused (App Store A5)

**Evidence:** `b2b.ts` reads `companies` query; comments say not `companyCreate`. TOML still has `write_companies`.

**AI decision (ask owner if listing includes B2B write):**

- **Default for App Store safety:** Remove `write_companies` from `app/shopify.app.toml`; keep `read_companies` only if B2B read demo is claimed + Plus gate clear.
- Update `docs/SCOPES.md` same day.
- If owner wants Shopify company create: implement validated `companyCreate` / `companyLocationCreate` via shopify-dev MCP validate, then keep scope.

---

### Wave F — UI residuals

| ID | Status | AI must do |
|----|--------|------------|
| F1 Home | Live checklist + health cards | Clear failures; Worker status accurate |
| F2 Connection | Exists | Smoke counts after test (partners/products) if not already |
| F3 Status/Logs/Records | Partial | Heartbeat; badges; BUG-1/2 |
| F4 Nav IA | Incomplete | BUG-3 |
| F5 Browser verification | Partial this session | Full 13-route walkthrough after fixes; follow UX 966px plan |

**UX plan:** Execute `docs/UX_UI_IMPROVEMENT_PLAN.md` (max-width 966px, empty states, no `inlineSize="large"`).

---

## 5. Master Plan V3 — incomplete / open items

### 5.1 Human prerequisites (agent cannot finish)

| ID | Item | Status | Owner action |
|----|------|--------|--------------|
| H3 | Protected customer data Level 2 | **OPEN** | Partner Dashboard request + Level 1/2 evidence |
| H4 | Hosting, domain, managed PG/Redis, `SHOPIFY_APP_URL` | **OPEN** (local partial) | Provide prod values; **ask before editing `.env`** |
| H5 | Final name, logo, support email, privacy URL | **OPEN** | Supply assets + privacy URL |
| H7 | Draft / final App Store listing | **OPEN** | Listing form |
| H8 | Data residency region | **OPEN** | EU vs US decision |
| BLOCKERS #8 | Payouts scopes | **OPEN** | Approve only if shipping payouts |
| Worker / Redis | Ops | Confirm Redis + worker process for demos |

### 5.2 Phases 10–12 / §22 (product incomplete)

| Item | Action for AI |
|------|----------------|
| Phase 10 billing | **Do not implement Billing API** (D-011 free app). Multi-store/company only. Ensure plan docs / DoD don’t require billing. |
| Public API | Stubs (`/api/v1/webhooks` 501 etc.) — complete only if owner prioritizes |
| Companion Odoo module | Scaffold only — install/verify against live Odoo versions if Phase 9 required |
| Alerts email/Slack | Needs real SMTP/endpoints from owner |
| Security.md sign-off | Complete SECURITY.md; owner sign |
| Soak / beta / feature flags (§22.16) | Per-merchant toggles before broad beta |
| App Store prep (§22.15) | Follow `APP_STORE_SUBMISSION_CHECKLIST.md` early |

### 5.3 §8 feature honesty

Do **not** mark Master Plan / listing features done without PARITY_MATRIX evidence. Known overclaim risks:

- Bidirectional orders (handler shopify→Odoo only)
- Full addresses
- Full B2B catalogs/terms
- Payouts live posting
- AI matching / NL rules as production-grade
- Lots/expiry / no-oversell guarantees

---

## 6. App Store submission — incomplete blockers (must all clear)

Full checklist: `APP_STORE_SUBMISSION_CHECKLIST.md` (repo root). Summary for AI:

| ID | Blocker | AI vs Human | Concrete next steps |
|----|---------|-------------|---------------------|
| A1 | Production HTTPS + TOML URLs | Human host + AI TOML update **after** owner gives URL | Replace `https://localhost`; set redirect URLs; deploy; retest embed |
| A2 | PCD Level 2 | **Human** | Partner → Access requests; evidence pack §E in checklist |
| A3 | Finished product / no error spam | **AI** | BUG-1, BUG-2, BUG-3, map taxes, run audit, worker running, `make verify` |
| A4 | Accurate listing claims | Human + AI | Lock v1 demo path; rewrite listing; hide/gate unfinished CTAs |
| A5 | Scopes minimal | **AI** | Remove unused `write_companies` (TASK-E5-SCOPE); re-audit TOML vs code |
| A6 | Privacy URL + listing assets | **Human** | Privacy page, icon, screenshots, support email |
| A7 | Screencast + Odoo review credentials | **Human** | Seed Odoo; no 2FA; English screencast |
| A8 | Compliance webhooks live on prod | AI verify + Human prod | HMAC 401/2xx; uninstall wipe; redact timelines |

**Recommended AI work order (minimize rejection):**

1. BUG-1, BUG-2, BUG-3, A5 scopes, tax mapping UX, audit run path  
2. UX polish + Failed 24h = 0 on demo store  
3. Stop — wait for A1/A2/A6/A7 human  
4. Prod compliance A8 dry-run  
5. Listing alignment A4  
6. Submit only when checklist A1–A8 all `[x]`

---

## 7. Setup checklist on demo store (merchant-facing incomplete)

From live Dashboard:

| Step | Status | AI / Owner action |
|------|--------|-------------------|
| Connect Odoo | Done | Keep working |
| Run first-sync audit | **To do** | Ensure worker running; open `/app/audit`; enqueue audit job; confirm Audit runs ≥ 1; checklist flips Done |
| Map taxes | **To do** | `/app/mappings` tax tab — create ≥1 TaxMapping with real Odoo `account.tax` id (verify via connection); count > 0 |
| Verify webhooks | Done | After PCD, re-verify ORDERS_* registration |

---

## 8. Protected customer data & webhooks (BLOCKED-HUMAN detail)

**Fact (docs + prior live ACCESS_DENIED):** Without H3 approval:

- Cannot register `ORDERS_*` / sensitive `customers/*` webhooks via Admin API
- Order GraphQL may be `ACCESS_DENIED` / redacted
- Order sync was proven via **HMAC-signed** `POST /webhooks/sync` only

**After owner approves PCD, AI must:**

1. Re-run webhook subscription sync (`syncWebhookSubscriptions` or install path).
2. Confirm topics registered in Partner/Dev Console.
3. Create real order on store → webhook → worker → Odoo SO (not only signed fixture).
4. Update `docs/BLOCKERS.md` + `docs/PARITY_MATRIX.md` + `docs/VERIFIED_FACTS.md` with date + evidence.
5. Never claim “live Shopify order webhooks” before this.

---

## 9. File map — where to edit

| Concern | Primary files |
|---------|----------------|
| Manual sync direction / enqueue | `app/app/routes/app.records.tsx`, `app/app/routes/app._index.tsx`, `app/app/routes/app.logs.tsx` |
| Payload hydrate | `app/app/sync-runtime.server.ts` |
| Persist enqueue | `app/app/persistence.server.ts` |
| Webhook enqueue | `app/app/webhooks.runtime.server.ts`, `app/app/routes/webhooks.sync.tsx`, `packages/sync/src/job-dispatch.ts` |
| Product handler | `packages/sync/src/handlers/products.ts` |
| Order handler | `packages/sync/src/handlers/orders.ts` |
| Customer addresses | `packages/sync/src/handlers/customers.ts`, mapping + webhook adapters |
| Nav | `app/app/routes/app.tsx`, i18n |
| Scopes / TOML | `app/shopify.app.toml`, `docs/SCOPES.md` |
| Mappings UI | `app/app/routes/app.mappings.tsx` |
| Audit | `app/app/routes/app.audit.tsx`, `app/app/audit.server.ts` |
| Worker | `scripts/worker.ts` |
| Compliance | `app/app/routes/webhooks.compliance.tsx`, `webhooks.app.uninstalled.tsx` |
| B2B | `packages/sync/src/handlers/b2b.ts` |

---

## 10. Definition of Done for the next AI session (minimum shippable demo)

A session is “demo-ready” (still not App Store ready) when:

- [x] `make verify` PASS — **2026-12-03 evening: 334 unit + 6 integration**
- [x] Worker running during demo; Dashboard Worker = Active — **heartbeat + `ODOO_ALLOW_*` for local http Odoo**
- [x] Tax mapping ≥ 1; audit run ≥ 1; checklist all Done — **Sales Tax 5%→3; audit `cmx7lamc` 43 findings**
- [x] Manual product Sync direction + hydrate path coded — **live completed: EntityLink product `29` status ok, `lastSyncedAt` set**
- [x] Manual order Sync forces `shopify_to_odoo` + Order hydrate — **live may still ACCESS_DENIED without PCD**
- [x] Failed last 24h = 0 unexplained errors — **cleared pre-fix hydrate/type/variant/SSRF failures after root-cause fixes**
- [x] NAV includes Audit; Conflicts/Reports linked from Logs/Status
- [x] `write_companies` removed; `docs/SCOPES.md` updated
- [x] VERIFIED_FACTS updated for hydrate queries
- [x] **Git:** single branch **`main`** on GitHub (`Shopify-Odoo-Connector-RP`); phase branches deleted; env files stripped from history (rotate Shopify client secret if old `.env` was ever exposed).

### AI progress log (2026-12-04)
- Consolidated `phase/0-environment` + `phase/1-skeleton` into `main`, force-pushed after history rewrite (no committed `.env`), deleted remote phase branches.
- `eslint.config.js`: ignore `app/.vite/` so `make verify` passes after local `shopify app dev`.

### AI progress log (2026-12-03 session)
- BUG-1/2: entity-aware direction; product/order/customer hydrate via Admin GraphQL / Odoo
- A2.2: `enqueueSyncWebhook` → `enqueueSyncJob` (shared path)
- D3.3: customer address → `res.partner` street/city/zip/country_id/state_id + tests
- UX: Home worker/PCD banners; Status worker banner; Audit 3s poll; Reports counts+date; Logs expand; Matching empty CTA; Settings schedule badge; Connection Odoo 16–19 helper; Rules applied badge; Conflicts unused logs fetch removed
- Live point 2: tax map + audit completed on demo store
- Product live sync root causes fixed: (1) `connector_api` needs `stock`+`mrp` groups (bootstrap_api_key.py); (2) omit `type`/`is_storable` on template update; (3) single-variant SKU rename updates existing `product.product`; (4) handler returns `odooId` so EntityLink stays `ok`; (5) JSON-RPC surfaces `data.message`
- Records UI form POST still returns Bad Request under Playwright (session token); enqueue via worker path verified

App Store ready additionally requires A1, A2, A4, A6, A7, A8 human items.

---

## 11. What is already good (do not rewrite)

- Embedded React Router 7 + Polaris App Home + AppProvider
- GraphQL Admin API version **2026-10**
- Free app (D-011) — no Billing API
- Compliance webhook routes + TOML `compliance_topics`
- Batch 1 live paid order → SO + invoice + payment (HMAC path / Odoo16 proof docs)
- Order idempotent upsert / cancel without duplicate SO
- Product shopify→odoo upsert + delete archive
- Inventory quant by product+location
- Customer email match + delete archive (no create)
- Fulfillment handler + poller code paths
- `make verify` green (329+6) as of 2026-12-03

---

## 12. Working rules (non-negotiable)

1. **MCPs first** for Shopify GraphQL (`learn_shopify_api` → `search_docs_chunks` → `validate`). Record facts in `docs/VERIFIED_FACTS.md` with URL + date.
2. **Odoo:** official docs + `fields_get` / Docker — never invent models/fields.
3. **Root cause first** — no OR-chains to paper over missing hydrate data.
4. **Ask owner** before `.env`, hosting URLs, topic names, scope additions that need Partner approval.
5. **Honesty:** mark `assumed` / `BLOCKED-HUMAN` rather than fake parity.
6. **No proprietary Synco copying.**
7. **No commit/push/deploy** until owner asks (2026-12-04: owner approved main-only push + follow-up verify).

---

## 13. Suggested first PR / session task list (ordered)

1. Fix BUG-1 (records direction + hydrate shopify product).  
2. Fix BUG-2 (order payload direction + hydrate / UI guard).  
3. Add Audit/Conflicts/Reports to NAV + i18n.  
4. Remove `write_companies` (or implement write) + update SCOPES.md.  
5. Ensure worker heartbeat visible; document run command.  
6. Map one tax + run one audit on demo store; clear Failed 24h.  
7. Unify webhook enqueue (A2.2) with tests.  
8. Customer address mapping (D3.3) + tests.  
9. Execute UX 966px pass on all routes.  
10. Stop for owner: PCD, hosting, privacy URL, listing assets.

---

## 14. Evidence appendix — error strings to grep

When validating fixes, these strings must **disappear** from Dashboard Recent errors / SyncLog for new jobs:

```
Missing odooTemplate or shopifyProduct for direction
MVP order handler is shopify_to_odoo only
```

Grep locations:

```bash
rg -n "Missing odooTemplate|shopify_to_odoo only" packages/sync/src/handlers
rg -n "direction = link.entityType === \"order\"" app/app/routes/app.records.tsx
rg -n "write_companies" app/shopify.app.toml docs/SCOPES.md
rg -n "enqueueWebhookJob|enqueueSyncJob" app packages/sync
```

---

*End of handoff. Re-verify live Admin + `make verify` at the start of every new session before marking items done.*

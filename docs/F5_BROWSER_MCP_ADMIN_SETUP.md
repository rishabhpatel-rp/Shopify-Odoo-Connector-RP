# F5 — Full Browser MCP Admin setup path

Wave F5. Verify the Admin setup end-to-end with **Browser MCP** (`playwright_*` or `chrome-devtools_*`) against a live `shopify app dev` preview. **No live Shopify OAuth in CI**; this is the manual/Browser-MCP path.

## Prerequisites (human / BLOCKED-HUMAN in sandbox)
- Shopify Partner account + organization; **dev store** (`shopify store create dev --json` or pick existing).
- `app/.env`: `SHOPIFY_API_KEY`, `SHOPIFY_API_SECRET`, `SHOPIFY_APP_URL`, `ENCRYPTION_MASTER_KEY`, `DATABASE_URL`, `REDIS_URL`.
- Postgres + Redis (`docker compose up -d app-db redis`); `npx prisma migrate deploy`.
- **Odoo** 16–19 (Docker `make demo-env`, `make check-odoo`) for connection test; see `docs/DEMO_ODOO_SHOPIFY.md`.
- Sync worker: `npx tsx scripts/worker.ts` (REDIS_URL mandatory). `make worker`.
- `shopify app config validate --json` → `{ "valid": true, "issues": [] }`.

## 1. Start preview
```bash
cd app && shopify app dev --no-input
# Preview URL: https://admin.shopify.com/store/<store>/apps/<client_id>?dev-console=show
```
**Verified offline in this environment (2026-12-03):** Shopify CLI 4.9.4; org **Brainvire**; app **Odoo Connector**; dev store `rishabh-dev-store-mdqu0epm.myshopify.com`; `shopify app config validate --json` `valid:true`; preview proxy started. **Polaris components** (`s-page`, `s-section`, `s-banner`, `s-link`, `s-badge`, `s-table*`, `s-select`, `s-option`, `s-checkbox`, `s-button`, `s-stack`, `s-text-field`, `s-url-field`, `s-password-field`) **`shopify-dev_validate`-clean** (polaris-app-home v2.0). **App nav** `s-app-nav` + `s-link`, **single level** (Shopify cannot nest nav items); F4 grouped ordering Setup→Sync→Advanced.

## 2. Browser MCP Admin setup path (4 steps; plan F5)
Use `playwright_browser_*` (or `chrome-devtools_*`). A fresh browser must **log in to Shopify admin** first (`accounts.shopify.com`); then open the **Preview URL**. **BLOCKED-HUMAN here:** no Shopify login session in sandbox + no Docker Odoo + (for step 4) no store writes.

### Step 1 — Open app → checklist visible
```
playwright_browser_navigate { url: "<Preview URL>" }
playwright_browser_snapshot
```
Expect `/app` **Odoo Connector** + **Setup checklist** (Connect Odoo / Map taxes / Run first-sync audit / webhooks) + **Health cards**. (F1.)
- App-Nav links grouped **Setup / Sync / Advanced**. (F4.)
- i18n: `?locale=en|es|de|fr` or `Accept-Language`. (E8.)

### Step 2 — Connection test against Docker Odoo
Navigate `/app/connection`; fill `s-url-field`(Odoo URL) + `s-text-field`(Database) + `s-text-field`(Username) + `s-password-field`(API key); submit `Test connection`.
Expect `s-banner` success + **version · adapter · edition · smoke counts (partners, products)**; **map taxes if missing** link → `/app/mappings`. (F2.) API key never shown after save; encrypted. **Blocked** without Docker Odoo.

### Step 3 — Run audit → job completes
Navigate `/app/audit`; start audit. `/app/status` **Queue** depth + **worker heartbeat**; `/app/logs` shows job `completed`; `SyncJob` no `pending`. (F3; read-only audit.) **Blocked** without worker + DB + Odoo + Shopify session.

### Step 4 — Trigger test order → Records/Logs, no duplicate
Create a test order in the dev store. `/app/records` **order** `s-badge` synced + **deep link** to Shopify admin; `/app/logs` `order` event; **no duplicate** `sale.order` (EntityLink upsert; `orders/create`+`orders/paid` one order). (F3; Wave B.) **Blocked** without logged-in store + worker + Odoo.

## 3. What WAS verified offline (no login needed)
- `shopify app config validate --json` → valid (incl. Wave E4 `$app` metafields + `$app` metaobject + scopes).
- `shopify app dev` starts, tunnel + preview URL, no TOML errors.
- **Polaris `shopify-dev_validate`** on generated Admin JSX.
- `make verify` green; F1–F4 render structure; F5 path documented.
- **Browser MCP:** `playwright_browser_navigate` reached Shopify login (auth wall), confirming the app route is served and auth is required.

## 4. BLOCKED-HUMAN (record; don't invent)
- No Shopify org/login in sandbox → cannot click through a logged-in admin. 
- No Docker daemon → no local Odoo; connection test + audit + order flow not run live. 
- See `docs/BLOCKERS.md` (B-SHOPIFY-AUTH, B-DOCKER).

# Phase 1 Report — Skeleton & Platform 🛑

Phase: **1 — Skeleton and platform** (plan §11). Branch `phase/1-skeleton`.  
Date: 2026-12-02 (updated after RR scaffold merge). Predecessor: `docs/PHASE_REPORT_0.md`.

## What was built

### Platform packages (offline-verified)
- `packages/crypto` — AES-256-GCM envelope, rotation, redaction + tests
- `packages/core/tenancy` — `assertShopId`, `scopeQuery`, `assertSameTenant`, `E_TENANT_ISOLATION` + tests
- `packages/sync` — `verifyShopifyWebhookHmac`, `receiveShopifyWebhook` (verify→dedupe→enqueue), `webhookAcceptanceToResponse`, `WebhookManager`, privacy/uninstall stubs + tests
- ESLint tenant rule: bans direct `prisma.findMany|deleteMany|updateMany` outside tests/`db.server.ts`

### React Router app (official template merge)
Scaffolded from Shopify `reactRouter` TypeScript template (`shopify app init`), merged into monorepo `app/`:
- `root.tsx`, `entry.server.tsx`, `routes.ts`, `vite.config.ts`, `shopify.web.toml`, `db.server.ts`
- `shopify.server.ts` — `ApiVersion.October26` (`2026-10`), Prisma session storage, `authenticate.admin` / `authenticate.webhook`
- Routes: `auth.$`, `app` layout (session-token), `app._index` (shop + plan query — **shopify-dev_validate** ✅),  
  `webhooks.app.uninstalled`, `webhooks.app.scopes_update`, `webhooks.compliance`
- `shopify.app.toml` — minimal scopes, relative webhook URIs, `automatically_update_urls_on_dev = true`, handle `bv-odoo-connector`
- Prisma: `Shop` + `Session` (migration `20261202150000_phase1_session` applied to local app-db `:5433`)

## Acceptance criteria

| Phase-1 AC | Status | Evidence |
|---|---|---|
| Scaffold app; session-token; `authenticate.admin` | **Done (code)** | Official RR shell + `app.tsx` / `app._index` loaders |
| Minimal scopes | **Done** | `shopify.app.toml` + `docs/SCOPES.md`; `shopify app config validate` = valid |
| Invalid HMAC rejected | **PASS** | `webhook-hmac.test.ts`, `webhook-http.test.ts` → **401** |
| Tenant-isolation test | **PASS** | `tenancy.test.ts` + webhook cross-tenant dedupe + ESLint rule |
| Webhook receiver + privacy/uninstall stubs | **Done** | Routes + `privacy.ts` stubs (full wipe Phase 11) |
| Encryption package | **Done** | `@shopify-odoo/crypto` tests green |
| `make verify` | **PASS** | lint + typecheck + **55 unit** + **6 integration** (2026-12-02) |
| Installs / reinstalls on dev store | **Owner action** | Run from `app/`: `npx shopify app dev` → open preview → install. CLI auth already done earlier; needs interactive tunnel session. |
| Unauthenticated → 401 (§22.13) live | **Partial** | Loaders call `authenticate.admin` (redirect/401 via Shopify library). No separate HTTP integration harness yet. |

## Demo

```bash
make verify
cd app && npx shopify app config validate
cd app && npx shopify app dev   # owner: install on rishabh-dev-store-mdqu0epm.myshopify.com
sg docker -c 'make check-odoo' # still green from Phase 0 unblock
```

## Known gaps (honest)
- Live install/reinstall AC requires owner to keep `shopify app dev` running and install in Admin (not claimable from this report alone).
- Webhook GraphQL create/update against live shop happens when CLI registers subscriptions during `app dev` / deploy.
- `shopifyPlan` read on index; durable `Shop.shopifyPlan` write + `requiresPlus` gating still Phase 5/7.
- Privacy stubs only — full deletion Phase 11.
- **No commit/push** until owner asks (req4). 🛑 owner approval before merge.

## Verdict
Phase-1 **code + offline AC** are complete (`make verify`, HMAC 401, tenant isolation, RR app + webhook routes + Session DB).  
**Live install AC** remains an owner-run step with `shopify app dev`. Not claiming “perfectly closed” until that demo + 🛑.

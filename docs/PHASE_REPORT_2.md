# Phase 2 Report — Odoo Connectivity

Phase: **2 — Odoo connectivity** (plan §11, 🛑 gate). Branch `phase/1-skeleton` (work tree; no commit). Date 2026-12-02. Predecessor `docs/PHASE_REPORT_1.md`.

## What was built / verified (all `make verify`-green)

### `packages/odoo-client` additions
- **`retry.ts`** — `classifyOdooError` (transient | lock | permanent | auth | unknown); `isRetryable`; `withRetry` exponential backoff + jitter; **§22.11 lock contention**: `LockNotAvailable`/`deadlock`/serialization → `lock`, short **1–3 s jitter, max 5 attempts**, separate from standard backoff. **Applied inside `JsonRpcTransport.call`, `Json2Transport.call`, `XmlRpcTransport.callRpc`.** Exported.
- **`capabilities.ts`** — `hasEnterprise`, **`requiresEnterprise`** (§22.6 name), `assertEnterprise`, `detectCapabilities` (§6.3 best-effort, never throws): version/major/edition/adapter + `enterprise`, `modules`, `multiCompany`, `warehouses`, `currencies`, notes. **§22.6 `enterprise`** detection (`account_accountant`/`*_enterprise`/edition).
- **`diagnostics.ts`** — `diagnoseOdooError` → readable `{code, category, userMessage, fix, retryable}` mapped to `docs/ERROR_CODES.md`: `E_ODOO_AUTH`, `E_ODOO_API_BLOCKED`, `E_ODOO_WRONG_DB`, `E_ODOO_UNREACHABLE`, `E_ODOO_TIMEOUT`, `E_ODOO_SERVER`, `E_ODOO_LOCK`, `E_ODOO_RPC`, `E_ODOO_XMLRPC_FAULT`, `E_ODOO_HTTP`, `E_ODOO_RIGHTS`, `E_ODOO_MODULE_MISSING`, `E_ODOO_EDITION`, `E_ODOO_CONFIG`. **Wrong DB / bad key / blocked API-plan / missing modules / insufficient rights → clear messages.**
- **`secure-storage.ts`** — `encryptOdooCredentials` / `decryptOdooCredentials` / `rotateOdooApiKeyEnvelope`; **AES-256-GCM envelope + rotation** via `@shopify-odoo/crypto`; **no plaintext apiKey stored**; `ENCRYPTION_MASTER_KEY`; secrets never logged (`redact`).
- **`connect()`** now runs full `detectCapabilities` on authenticated connect; still returns `externalApiAvailable:false` + note on auth failure. Three transports + `chooseAdapter` (16/17/18→jsonrpc; **19+→json2** primary, RPC fallback) retained.
- **`prisma/schema.prisma`** — **`OdooConnection`** model: `shopId`, url/db/username, **`apiKeyEnc`** (no plaintext), version/major/edition/adapter, `capabilities`, `hosting`, `companyId`, `status`, `lastCheckedAt`, `lastError*`, `bridgeSecretEnc`, `@@unique(shopId,url,db)`, `@@index(shopId)`. `prisma generate` ok. **Multi-tenant.**
- **🔴 BUG FIX:** `Json2Transport.create` sent `values`; **Odoo 19 JSON-2 `create` binds `vals_list`.** Fixed (`vals_list`, accepts single dict or list).

### Verification against REAL Docker Odoo 16/17/18/19 (`sg docker`, Compose V2)
- `make check-odoo`: all `ok:true`; 16→jsonrpc, 17→jsonrpc, 18→jsonrpc, 19→json2; `searchRead`+`searchCount`+PII-redacted sample. 
- **CRUD AC** `scripts/odoo-crud-check.ts` (`set -a;. .env.odoo;npx tsx scripts/odoo-crud-check.ts`): for each of **ODOO16/17/18/19**: `connect` → **create** `res.partner` → **read** back (name match) → **unlink/delete** → assert gone; plus capability report. **`ok:true` ×4, exit 0.** See `docs/…` evidence; secrets redacted.
- `make verify`: **lint 0 errors + typecheck + 58 unit + 6 integration PASS.**

## Phase-2 AC — honest status
| AC | Status |
|---|---|
| `OdooTransport` Json2 + JsonRpc + XmlRpc | **done** (existing + retry wired) |
| version + **edition** detection | **done** (`serverVersion`, `detectEdition`, `GET /web/version`, RPC fallback) |
| **capability diagnostics** (§6.3/§22.6 incl. enterprise) | **done** (`detectCapabilities`, notes; `requiresEnterprise`) |
| retry + backoff+jitter + per-tenant limits + redacted logs | **retry+backoff+jitter done**; per-tenant concurrency/rate-limit → **Phase 3 (queue)**; redaction done |
| clear messages: wrong DB / bad key / **blocked API/plan** / missing modules / insufficient rights | **done** (`diagnoseOdooError`); note Odoo Online external API **Custom-plan-only** (VERIFIED_FACTS) |
| **connect + diagnose + searchRead + create/read/delete partner on Odoo 16–19** | **PASS live** (`make check-odoo` + `odoo-crud-check`) |
| **§22.2 at least one `make check-odoo` on real Docker Odoo in report** | **done** |
| **secrets never in logs** | **done** (`redact`, no key in output, encrypted at rest; tests) |
| **§22.11 lock/deadlock transient** | **done** (`E_ODOO_LOCK`, short-jitter ≤5; chaos test = Phase 3) |
| **§22.6 Enterprise gating + `requiresEnterprise` + UI notice** | **helper + capability done; `/connection` UI notice → blocked (no app runtime); Pricelist/multi-company gating wiring → Phase 7** |
| **encrypted storage + rotation** | **done** (`secure-storage`, `rewrap`, `OdooConnection.apiKeyEnc`; rotation test) |
| **`/connection` form (test, diagnostics, rotate key, adapter/plan notes)** | **`/app/connection` wired** (React Router + Polaris web components): test/save, encrypt `apiKeyEnc`, diagnostics banner, enterprise gate note. Live embedded install still owner-run (`shopify app dev`). Rotate-key UI button deferred (API `rotateOdooApiKeyEnvelope` exists). |
| **SSRF protection on Odoo URL** | **Phase 11** (plan); not added here |
| **B-DOCKER cleared** | **§22.2 satisfied** via `sg docker` (Compose V2); `make check-odoo` real Odoo green |

## Key discovery (honest)
Local Docker `connector_api` had **only `base.group_system`, insufficient**: `ir.model.access` + Odoo `_is_admin = base.group_erp_manager`, and `_get_allowed_models` is **`@ormcache`** (needs cache clear / restart). Fixed repo `scripts/odoo/bootstrap_api_key.py` to grant **base.group_system + base.group_erp_manager + base.group_partner_manager**, additive/idempotent, `clear_caches()`. Odoo 19 JSON-2 `create` requires `vals_list` (bug fixed). **No data invented; temp `__connector_crud_*` partners created then deleted.**

## Known gaps
Live install/reinstall still owner-run; no live `webhookSubscription*` repair yet; per-tenant rate-limit → Phase 3 queue; SSRF → Phase 11; **not committing** (req 4). Re-verified CRUD 2026-12-02: `ok:true` ×4 on Docker Odoo 16–19 (`make check-odoo-crud`).

## Verdict
Phase-2 **offline + real-Docker-Odoo** AC **PASS** including partner CRUD; `/app/connection` route added on same branch. **Not merging/committing** until owner asks.

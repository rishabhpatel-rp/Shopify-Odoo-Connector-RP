# Phase 11 report — Compliance, security, listing (Batch 6: privacy/uninstall, SSRF, security doc + Snyk)

**Branch:** `phase/1-skeleton`. **Not committed.** `make verify` **PASS**. `docs/SECURITY.md` **DRAFT — not signed off**.

## Privacy + uninstall completion
- `packages/sync/src/privacy.ts` unchanged dispatch; **real hooks** `app/app/privacy.server.ts` `dbPrivacyHooks` (not `noopPrivacyHooks`).
- `app.routes/webhooks.compliance.tsx` + `webhooks.app.uninstalled.tsx` wired.
- **customers/data_request**: `PrivacyRequest` (PII-minimizing; no raw PII).
- **customers/redact**: delete customer `EntityLink`, customer `SyncJob`/`SyncLog`, **scrub `WebhookEvent.rawBody`**, no PII, idempotent, shop-scoped; `E_PRIVACY_*`.
- **shop/redact**: `redactShop` deletes **all** shop rows incl encrypted `OdooConnection`, `ApiKey`, `Alert`, `Session`, `PrivacyRequest`, `WorkerHeartbeat`, `Shop`. 48h. shopId-scoped.
- **app/uninstalled**: **webhook removal** (`webhookSubscriptions` + `webhookSubscriptionDelete`, Admin 2026-10 **validated**; TOML subs auto-removed; token-revoked best-effort), **credential deletion**, session wipe, `uninstalledAt`, `accessTokenEnc=null`.
- Prisma `PrivacyRequest` + migration. **Mandatory webhooks already in `app/shopify.app.toml`.**
- Tests `app.app/privacy.server.test.ts` (7) + `packages/sync/src/privacy.test.ts` + `webhook-hmac.test.ts`. HMAC + 200.
- **Protected-data minimization**; no PII/secrets; retention; `redact`. **BLOCKED-HUMAN**: protected-data H3, region/DPA/privacy URL, App Store review.

## SSRF (Phase 11) — `packages/odoo-client/src/ssrf.ts`
- `assertSafeOdooUrl` + `resolveAndAssertSafe` + `isBlockedIp`; **HTTPS**; no embedded creds; blocked schemes; **DNS resolve + reject if any address blocked**; **private RFC1918 / loopback / link-local / CGNAT / metadata / multicast / reserved / IPv4-mapped-IPv6 / NAT64 / numeric-IPv4 tricks / internal hostnames**; **no redirects**; timeout; size; **not retried**; `E_ODOO_SSRF_BLOCKED`. Wired `httpJson` + `safeFetch` (`XmlRpcTransport`). 
- Explicit self-hosted opt-in `ODOO_ALLOW_PRIVATE_NETWORKS`/`ODOO_ALLOW_INSECURE_HTTP`/`ODOO_SSRF_ALLOWED_HOSTS`; **secure default**; integration test-only env; unit SSRF stub env. **SSRF tests** `ssrf.test.ts` (62).
- **Residual TOCTOU** + honest note in `docs/SECURITY.md`. Retry classifier `E_ODOO_SSRF_BLOCKED`→permanent.

## Security doc
`docs/SECURITY.md` draft. `docs/ERROR_CODES.md` + `E_ODOO_SSRF_BLOCKED`/`E_BRIDGE_*`/`E_API_KEY_*`/`E_ALERT_*`/`E_IMPORT_*`/`E_PRIVACY_*`. 

## Snyk SCA + code scan (this Batch 6)
- `snyk_snyk_sca_scan` + `npx snyk test --all-projects`, `snyk_snyk_code_scan` + `npx snyk code test`. Snyk authed `rishabhpatel-rp`.
- **SCA**: applied **non-breaking `overrides`** `tinypool@2.1.2`, `deepmerge-ts@8.0.0`, `effect@3.22.1`. `npm audit` **13 → 7 moderate**, **no critical/high**. `make verify` still PASS. 
- **Residual (documented, no non-breaking fix; `--force` would break vitest/@react-router)**: `minimatch@9.0.9` (`@react-router/fs-routes` nested), `picomatch@4.0.7` (no fix published), `vite@7.3.8` (fix only `8.4.0-beta.2` beta; @react-router pins `7.18.5`), `minimatch@11` nested. Build-time transitive. 
- **Code scan**: fixed **HIGH Code Injection** `app.entry.server.tsx` (`setTimeout(abort,…)`→`setTimeout(()=>abort(),…)`, constant delay). Reviewed **Open Redirect** `entry.server.tsx` `<ServerRouter url={request.url}>` — **React Router route-configured; not arbitrary open redirect; noted residual**. Remaining **notes/low**: hardcoded **test** secrets (not real), `mock-odoo` local HTTP test server, `bootstrap_api_key.py` username constant. No real secrets. `snyk_snyk_send_feedback`.
- Secrets scan: no `.env*` committed; `make pre-pr`. (Snyk secret scan not separately invoked; code scan covered.)

## Known gaps / BLOCKED-HUMAN
Sign-off; Shopify App Store review; H3 protected data; region/DPA; real alert/alert channels; live Odoo/Shopify staging; Docker. Residual transitive advisories above. TOCTOU note.

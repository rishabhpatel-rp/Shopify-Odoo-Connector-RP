# SECURITY.md (draft) — Phase 11

**Status: DRAFT — not signed off.** Owner sign-off + Shopify App Store review pending (§22.15, §22.17).
Honest: items marked BLOCKED-HUMAN need operator infra/credentials; code-level protections are implemented + tested.

## Scope & tenancy
- Multi-tenant day one. **Every** tenant row carries `shopId`. Data layer `scopeQuery`/`assertShopId`/`assertSameTenant` + ESLint `no-restricted-syntax` blocking unscoped `prisma.findMany/deleteMany/updateMany`. Cross-shop = `E_TENANT_ISOLATION`. Multi-store/multi-company isolation tests (Phase 10).
- `shopId` is canonical tenant key. Odoo `companyId` per connection; no cross-company writes.

## Authentication
- **Shopify**: session tokens; `authenticate.admin` on **every** loader/action; `authenticatedFetch`. App Bridge. (§22.13)
- **Webhooks**: HMAC-SHA256 on **raw body**, constant-time compare, invalid → 401. Shopify webhook `X-Shopify-Hmac-Sha256`. Dedupe `X-Shopify-Webhook-Id` + `WebhookEvent`. 
- **Companion bridge**: separate HMAC contract `X-Shopify-Bridge-Signature=v1=<hex>`, `X-Shopify-Bridge-Timestamp`, `X-Shopify-Bridge-Nonce`, ±5min replay window, durable nonce replay protection, unknown-shop reject; `bridgeSecretEnc`. (`/webhooks/bridge`.)
- **Public API** (Phase 10, NO billing): `Authorization: Bearer soc_...`, SHA-256 `keyHash`, plaintext once, scopes, `enabled`, `lastUsedAt`, per-key `RateLimiter`, constant-time. **No billing/app-charge scopes** (D-011/§22.1).

## Secrets
- Envelope encryption AES-256-GCM `@shopify-odoo/crypto` `EnvelopeCipher`; `ENCRYPTION_MASTER_KEY`; `kid`; rewrap rotation. `OdooConnection.apiKeyEnc`, `Shop.accessTokenEnc`, `OdooConnection.bridgeSecretEnc`, `Session`. **No plaintext secrets at rest.**
- **Never log secrets or raw PII**: `redact`/`redactString`; no raw bodies in logs; alerts carry no PII; CSV exports exclude secrets; SyncLog detail redacted. Log-redaction tests.
- No `.env*` committed; `make pre-pr` no env/secrets staged. 

## SSRF (Phase 11) — `packages/odoo-client/src/ssrf.ts`
Operator-supplied **Odoo URL**: require **HTTPS**; reject embedded credentials; block dangerous schemes; **DNS resolve + reject if ANY address is blocked**; block **private RFC1918 / loopback / link-local / CGNAT 100.64/10 / metadata (169.254.169.254, 100.100.100.200, fd00:ec2::254, metadata.google.internal) / multicast / reserved / IPv4-mapped-IPv6 / NAT64 / numeric-IPv4 tricks (decimal/hex)**; internal hostnames (`*.local`,`*.internal`,`localhost`,`kubernetes...`); **no redirects** (`redirect:error`); timeouts; size limits; SSRF not retried (`permanent`). `E_ODOO_SSRF_BLOCKED`. **SSRF tests** (`ssrf.test.ts` + transport tests).
- Explicit operator opt-ins for self-hosted LAN Odoo: `ODOO_ALLOW_PRIVATE_NETWORKS`, `ODOO_ALLOW_INSECURE_HTTP`, `ODOO_SSRF_ALLOWED_HOSTS`. **Default secure.**
- **Residual TOCTOU**: DNS re-resolution between check and fetch; mitigated by blocklist + no-redirect + re-validation. Full IP-pinning recommended for production hardening. Honest note.

## Privacy & compliance (Phase 11)
Mandatory **`customers/data_request`, `customers/redact`, `shop/redact`, `app/uninstalled`** (`app/shopify.app.toml` `compliance_topics` + `app/uninstalled`). Real hooks (`app/app/privacy.server.ts`), not noop:
- **customers/data_request**: record `PrivacyRequest`; no raw PII stored.
- **customers/redact**: delete customer `EntityLink`, customer `SyncJob`/`SyncLog`, scrub `WebhookEvent.rawBody`, no raw PII; idempotent; scoped by shopId.
- **shop/redact**: `redactShop` deletes **all** shop rows incl `OdooConnection` (encrypted creds), `ApiKey`, `Alert`, `Session`, `PrivacyRequest`. 48h semantics. 
- **app/uninstalled**: best-effort **webhook removal** (`webhookSubscriptionDelete`, `webhookSubscriptions`; validated Admin 2026-10; token may be revoked), **credential deletion** (`OdooConnection`, `bridgeSecretEnc`, `accessTokenEnc`), session wipe, `uninstalledAt`. TOML subs removed by Shopify.
- **Protected-data minimization**: store IDs/hashes not PII; `WebhookEvent.rawBody` scrubbed on redact; retention purge; no protected scopes without H3.
- **Data residency / transfer** (§22.17): **BLOCKED-HUMAN** hosting region; SCC/EU notes; `Shop.dataRegion` future; DPA + subprocessors in privacy policy (BLOCKED-HUMAN H5). `docs/SECURITY.md` records intent.

## Web/OWASP
- CSP/frame-ancestors for Shopify iframe (§22.13); no conflicting CSP. Rate limits per shop + IP + API key. HMAC. Session. Input validation. No secrets in client. CSRF via Shopify auth. Redact. Error codes `E_*`. 
- **Dependency audit + secrets scan + SAST**: **Snyk SCA + code scan** (this Batch 6); `npm audit`; no `.env` committed. Fix-what-AI-can applied. Residual advisories listed in Batch 6 report / `docs/BLOCKERS.md`.
- **Retention**: purge logs (default 90d); retention settings.

## Compliance webhooks are PII-minimizing + idempotent + return 200.

## Blocked-human
Real email/Slack/webhook alert delivery creds; protected-data approval H3; hosting region; DPA/privacy policy URL H5; App Store review; live Odoo/Shopify staging; Docker (B-DOCKER). Recorded `docs/BLOCKERS.md`.

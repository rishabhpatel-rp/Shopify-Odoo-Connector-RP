# Error-code catalog (`E_*`, single source of truth — plan §18 + §22.14)

Every `throw new SyncError(code, ...)` / `OdooError(code, ...)` / `ShopifyError(code, ...)` references a code **here**. UI shows `code` + user message + fix. **No raw secrets/PII.** `make pre-pr` cross-checks throws against this file (§22.19 M5 / §22.14 CI lint). (`docs/DECISIONS.md`.)

| Code | Category | Cause | User-visible message | Programmatic fix |
|------|----------|-------|----------------------|------------------|
| `E_ODOO_AUTH` | connection | Bad API key/username/db | "Odoo credentials rejected. Re-enter your API key." | Re-prompt credentials; rotate key |
| `E_ODOO_API_BLOCKED` | connection | Custom plan required on Odoo Online / no external API | "Odoo Online API access requires the Custom plan." | Link to Odoo upgrade; use self-hosted |
| `E_ODOO_UNREACHABLE` | connection | DNS/TCP/connection refused | "Can't reach Odoo. Check URL." | Check URL/hosting/firewall; SSRF-safe retry |
| `E_ODOO_TIMEOUT` | connection | Request timeout | "Odoo timed out." | Retry w/ backoff |
| `E_ODOO_SERVER` | odoo | HTTP 5xx / Odoo internal | "Odoo server error." | Retry; classify `LockNotAvailable`/`deadlock` transient (§22.11) |
| `E_ODOO_RPC` | odoo | JSON-RPC error | "Odoo RPC error." | Inspect detail; verify `execute_kw` |
| `E_ODOO_XMLRPC_FAULT` | odoo | XML-RPC fault | "Odoo XML-RPC fault." | Map fault code |
| `E_ODOO_HTTP` | odoo | HTTP 4xx | "Odoo HTTP error." | Check status |
| `E_ODOO_CONFIG` | connection | Missing url/db/user/key | "Incomplete Odoo connection." | Complete `/connection` |
| `E_ODOO_MODULE_MISSING` | capability | Required Odoo module not installed | "Odoo module X is not installed." | Install module / disable feature |
| `E_ODOO_RIGHTS` | capability | Insufficient access rights | "Odoo user lacks rights for X." | Grant access group |
| `E_ODOO_EDITION` | capability | Enterprise-only feature on Community (§22.6) | "X requires Odoo Enterprise." | `requiresEnterprise()`; show notice |
| `E_ODOO_WRONG_DB` | connection | Database name invalid | "Odoo database not found." | Correct DB name |
| `E_SHOPIFY_AUTH` | shopify | Session-token/OAuth invalid | "Re-open the app in Shopify." | Re-auth (`authenticate.admin`) |
| `E_SHOPIFY_HMAC` | webhook | Invalid webhook HMAC | "Webhook rejected." | Verify raw-body secret; 401 |
| `E_SHOPIFY_THROTTLED` | shopify | GraphQL cost throttle / 429 | "Slowing down." | Read `throttleStatus`; backoff; honor retry-after (§22.19 M8) |
| `E_SHOPIFY_SCOPE` | shopify | Missing scope | "App lacks scope X." | Re-install with scope; `/webhooks/sync` re-register (§22.4) |
| `E_SHOPIFY_USER_ERROR` | shopify | GraphQL `userErrors` | "Shopify rejected change: …" | Surface `userErrors`; fix input; `shopify-dev_validate` |
| `E_PLUS_REQUIRED` | shopify | Plus-only feature on non-Plus (§22.7) | "X requires Shopify Plus." | `requiresPlus()`; notice |
| `E_MAPPING_TAX_MISSING` | mapping | Shopify tax no Odoo counterpart | "Tax rate X% is not mapped." | Link `/mappings` taxes |
| `E_MAPPING_CURRENCY` | mapping | Missing FX rate for multi-currency convert | "Currency rate missing for this order." | Use Shopify order rate (§22.5) or map manual rate |
| `E_MAPPING_JOURNAL` | mapping | Payout journal lines do not balance | "Payout journal is unbalanced." | Check fee/refund/net mapping |
| `E_MAPPING_*` | mapping | unmapped SKU/tax/shipping/journal/location/gateway | "X not mapped." | Link `/mappings`; unmapped policy |
| `E_UNMAPPED_PRODUCT` | mapping | Order line variant not linked | "Product not linked." | Unmapped policy (placeholder/skip/hold) |
| `E_JOB_*` | sync | job transient/permanent | "Sync issue." | Retry; dead-letter; `/logs` retry |
| `E_ODOO_LOCK` | sync | `LockNotAvailable`/`deadlock` (§22.11) | "Odoo busy." | Short-jitter retry ≤5 |
| `E_WEBHOOK_*` | webhook | invalid/expired/duplicate | — | Dedupe `X-Shopify-Webhook-Id`; `source` reconciliation §22.12 |
| `E_TENANT_*` | security | unscoped/missing `shopId` | "Tenant error." | Reject; never cross-tenant |
| `E_CRYPTO_*` | security | `E_CRYPTO_NO_KEY`/`AUTH_FAILED`/`UNKNOWN_KEY`/`MALFORMED` | "Encryption error." | Check `ENCRYPTION_MASTER_KEY`; rotation |
| `E_SSRF_*` | security | Odoo URL private/link-local/metadata | "URL blocked." | HTTPS + public DNS (Phase 11) |
| `E_UNKNOWN` | other | unexpected | "Unexpected error." | Log `correlationId`; retry; report |
| `E_ODOO_SSRF_BLOCKED` | security | Odoo URL non-HTTPS / private/loopback/link-local/CGNAT/metadata range / bad DNS / embedded creds (Phase 11 SSRF) | "Odoo URL blocked by SSRF protection." | HTTPS + public host; explicit `ODOO_ALLOW_PRIVATE_NETWORKS` for self-hosted; `docs/SECURITY.md` |
| `E_BRIDGE_*` | webhook | companion signed-push `E_BRIDGE_MALFORMED`/`MISSING_*`/`BAD_SIGNATURE`/`STALE_TIMESTAMP`/`REPLAYED_NONCE`/`UNKNOWN_SHOP`/`UNKNOWN_MODEL`/`ENQUEUE_FAILED`/`NOT_CONFIGURED`/`METHOD` | "Bridge push rejected." | Verify HMAC+timestamp+nonce; configure `bridgeSecretEnc`; `docs/PHASE_REPORT_9.md` |
| `E_API_KEY_*` | security | public API key `E_API_KEY_MISSING`/`MALFORMED`/`UNKNOWN`/`DISABLED`/`INSUFFICIENT_SCOPE`/`RATE_LIMITED`/`INTERNAL` (Phase 10; no billing) | "API key rejected." | `Authorization: Bearer soc_...`; scope; rate limit |
| `E_NOT_IMPLEMENTED` | other | public API stub (e.g. outgoing webhooks) | "Not implemented yet." | Stub; see `docs/PHASE_REPORT_10.md` |
| `E_ALERT_*` | ops | `E_ALERT_NO_SENDER`/`E_ALERT_EMAIL_NOT_CONFIGURED` | "Alert delivery skipped." | Configure channel/target; alerting never blocks sync |
| `E_IMPORT_*` | sync | `E_IMPORT_NOT_FOUND`/`E_IMPORT_UNKNOWN_INTENT`; per-item errors in `progress.errors` | "Import issue." | Resume from checkpoint; inspect `progress.errors`; `docs/PHASE_REPORT_8.md` |
| `E_PRIVACY_*` | compliance | `E_PRIVACY_NO_SHOP`; privacy webhook processing | "Privacy request error." | Idempotent; see `docs/SECURITY.md`; `docs/PHASE_REPORT_11.md` |
| `E_REPORT_UNKNOWN_TYPE` | other | CSV report `type` unknown | "Unknown report." | `sync-jobs`/`sync-logs`/`entity-links`/`conflicts`/`imports` |

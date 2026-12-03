# Phase 10 report — Multi-store, public API stubs (Batch 6; NO billing)

**Branch:** `phase/1-skeleton`. **Not committed.** `make verify` **PASS**. **No billing** (D-011/§22.1): no `appSubscription*`, no `/billing`, no app-charge scopes, no `Subscription`.

## Multi-store / multi-company isolation
- Multi-tenant `shopId` everywhere; `@shopify-odoo/core` `assertShopId`/`assertSameTenant`/`scopeQuery` + ESLint; **no unscoped queries**; `E_TENANT_ISOLATION`.
- **Multi-company**: `OdooConnection.companyId`; `HandlerContext.companyId` + `OdooSyncPort.companyId`; `buildHandlerContext` reads per-shop `companyId`; no cross-company writes; per-shop mappings. Two shops → one Odoo (separate companies) supported.
- **Isolation tests** `packages/sync/src/multi-tenant.test.ts` (9): two shops same Odoo separate companies no cross-contamination; `(shopId,entityType,shopifyId)` key; `assertSameTenant`; `scopeQuery`; `assertShopId`; companyId propagation; per-shop mappings; no cross-shop Odoo write; null company=default not other shop.
- Import `MemoryImportStore` + `processImport` shopId isolation (Phase 8); `MemoryAlertStore` shop + global; `PrismaApiKeyStore` shop-scoped; `redactShop` shopId-scoped.

## Public API stubs (X9; no billing)
- Prisma `ApiKey` + migration. `packages/sync/src/api-keys.ts` `hashApiKey` (SHA-256), `generateApiKey` (`soc_...`, plaintext once), `constantTimeEqualHex`, scopes, `hasScope`, `verifyApiKey`, `RateLimiter`. `E_API_KEY_*`. Tests.
- `app/app/api-key-auth.server.ts` `PrismaApiKeyStore`, `requireApiKey`, `createApiKey`, per-key rate limit. 
- Routes: `GET /api/v1/health` (unauth; M10 shape `{status,api,ts}`); `GET /api/v1/status`; `GET /api/v1/sync-jobs`; `GET|POST /api/v1/webhooks` **stub → 501 `E_NOT_IMPLEMENTED`**; tenant-scoped; `billing:null`. **Outgoing webhooks stub.** (Internal Shopify webhooks unaffected.)
- **Retention settings** documented; no billing.

## Known gaps
- Public API `/api/v1/*` are **stubs** + minimal reads; outgoing-webhook delivery not implemented (501). 
- Multi-company Odoo `company_id` injection not blanket-applied per model (verify `fields_get`); isolation guaranteed at app layer. 
- Not live-tested with two real shops + Odoo multi-company here.

# Phase 3 report — sync engine core

**Date:** 2026-12-02  
**Branch:** `phase/1-skeleton` (no commit/push)

## Delivered

| Area | Status |
|------|--------|
| Prisma `SyncJob` / `EntityLink` / `SyncLog` + migration | Done |
| `@shopify-odoo/queue` in-memory + optional Redis | Done |
| `SyncError`, `JobRunner`, `AuditRunner` | Done |
| Unit tests (queue + job runner + audit) | Done |

## Notes

- Every sync table row is scoped by `shopId` (rule 0.3); queue uses `@shopify-odoo/core` `assertShopId` / `scopeQuery` patterns.
- `JobRunner` with `dryRun: true` reads both sides but never calls write transports or `EntityLink` upsert.
- `AuditRunner` is read-only: Shopify/Odoo reads + `SyncLog` only; no `EntityLink` writes in audit/dry-run mode.
- Idempotency: handler-computed hashes compared to `EntityLink`; unchanged hashes → skip.
- Redis backend activates when `REDIS_URL` is set (`createJobQueue`); tests use in-memory only.

## Verify

Run: `npx prisma migrate deploy` (root `DATABASE_URL`), then `make verify`.
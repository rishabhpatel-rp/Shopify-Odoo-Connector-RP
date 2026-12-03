# PERFORMANCE.md — load notes (Phase 9) + budgets

Honest status: **code-level hardening + unit/integration tests; NOT load-tested against a live 10-shop
50-orders/min cluster here** (no live Shopify + Docker Odoo + Redis cluster in this sandbox; see
`docs/BLOCKERS.md`). Numbers below are **budgets/targets** to verify with k6 against staging, not
measured claims. See plan Phase 9 AC + §16 + §17.

## Targets (Phase 9 AC)

- **50 orders/min per shop** sustained; **10 busy shops** concurrently.
- **Odoo→Shopify latency**: documented with and without companion module (§6.4):
  - polling fallback (`write_date`, cursor + overlap window, `scripts/pollers/fulfillment-poller.ts`, `scripts/reconciliation.ts`): **seconds-to-minutes**, bounded by poll interval.
  - companion `shopify_connector_bridge` signed push (`/webhooks/bridge`): **near-real-time** (Odoo `ir.cron` retry interval + app enqueue); falls back to polling if module absent. Verify p95 in staging.
- **Webhook lag** alert threshold (§17, `isWebhookLag`): default 60s warning. **Stuck queue** (`isQueueStuck`): oldest pending > 60s warning. **Failure spike** (`isFailureSpike`): ≥N failed in window. Reconciliation gaps > 50/run alert (§22.12). Wired via `AlertDispatcher` (Phase 9 X6).

## Architecture for load

- **Event → job → idempotent handler**; per-record serialization `shopId:entity:id`; per-shop concurrency; backpressure reading `extensions.cost.throttleStatus`; retry exponential+jitter; dead-letter. (`packages/queue`, `packages/sync`.)
- **Queue**: own Redis queue (`REDIS_URL`) cross-process; in-memory fallback (single process). **REDIS_URL mandatory for real multi-process sync.** Worker `scripts/worker.ts` + `runWorker`. (D-027.)
- **DB**: Postgres + Prisma; tenant indexes `(shopId, entityType, status)`, `(shopId, createdAt)`, `(shopId, runAfter)`, `(shopId, entityType, odooModel, odooId)`; `SyncJob.idempotencyKey` unique; purge logs by retention (default 90d); **expand-contract migrations** (plan §22.8).
- **Rate limits**: Shopify GraphQL cost budget + `retry-after`; Odoo per-tenant throttle + adaptive backoff + **lock-aware transient retry** (`E_ODOO_LOCK`, §22.11); public API per-key `RateLimiter` (Phase 10); bridge replay window.
- **Large imports**: never in-request; resumable `ImportRun` + `processImport` checkpointing (Phase 8); Shopify **Bulk Operations** JSONL (`jsonlFetchPageFactory`, Wave E6); paged Odoo reads; no timeouts; `maxPages`/`pageSize`; **50k-record resumable** target (Phase 8 AC). CSV reports capped `MAX_ROWS=50_000`.
- **Webhook exhaustion**: Shopify ~19 retries / 48h; **cursor-based reconciliation** rescan since `lastSyncedAt - overlap` (§22.12); dedupe `X-Shopify-Webhook-Id` + `WebhookEvent`; nightly reconciliation (`scripts/reconciliation.ts`).

## Observability

Structured logs `{shopId, jobId, entity, correlationId}`; **no secrets/PII**; metrics: queue depth/latency, job outcomes by entity, API cost, webhook lag, Odoo latency, drift; alerts (§17) via `AlertDispatcher`. `/app/status` queue depth + worker heartbeat (`WorkerHeartbeat`). `/api/v1/health` (M10) + `/api/v1/status`. 

## Load test plan (run in staging; k6)

1. **Order burst**: 50 orders/min × 10 shops, mixed paid/refund/fulfill; assert no duplicates, eventual consistency, no `E_SHOPIFY_THROTTLED` blowup, p95 webhook→synced < target.
2. **Odoo→Shopify latency**: picking done → fulfillment; with vs without companion module; record p50/p95.
3. **50k historical import**: resumable; kill worker mid-run; resume; no duplicates; no request timeouts.
4. **429/5xx + Odoo down 10 min**: no duplicates, eventual consistency, alerts fire.
5. **Alert drills**: stuck queue, failure spike, webhook lag, Odoo unreachable, SSRF blocked, bridge bad-signature, reconciliation gaps>50 → `AlertDispatcher` fires (`packages/sync/src/alerts.test.ts` "alerts fire in drills").

## Known limits / honest notes

- **Not measured** in this sandbox. Budgets above are targets.
- Email alerts require operator SMTP/provider (`EmailAlertSender` records intent; **BLOCKED-HUMAN**). Slack/webhook need real endpoints.
- Multi-company Odoo writes rely on per-shop `OdooConnection.companyId` + isolation; **not** blanket `company_id` injection on every Odoo model (some models lack `company_id`); verify `fields_get` per model in staging.
- SSRF DNS check is re-resolution before fetch; documented TOCTOU residual mitigated by `redirect:error` + blocklist + re-validation (`docs/SECURITY.md`).

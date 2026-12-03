# Phase 9 report — Real-time bridge, alerts, performance (Batch 6: companion scaffold + signed-push + alerts + PERFORMANCE)

**Branch:** `phase/1-skeleton`. **Not committed.** `make verify` **PASS**.

## Companion Odoo module scaffold (code only; no live Odoo)
`odoo_module/shopify_connector_bridge/` (Odoo 18/19 conventions; **branch per major** for 16/17; not proprietary):
- `__manifest__.py`, `__init__.py`, `models/`, `controllers/`, `data/ir_cron.xml`, `security/ir.model.access.csv`, `README.md`.
- indexed `x_shopify_id` on `product.template`,`product.product`,`res.partner`,`sale.order`,`account.move`,`stock.picking` via `shopify.bridge.mixin`; explicit `_inherit`; `@api.model_create_multi`.
- `shopify.bridge.queue` internal retry queue + `_cron_retry_pending` exponential backoff; **never breaks caller**; best-effort.
- signed push create/write/unlink; `GET /shopify_bridge/ping` authenticated handshake (no secrets).
- config `ir.config_parameter`; **multi-company** `company_id` restrict.
- Verified Odoo conventions `docs/VERIFIED_FACTS.md` (2026-12-03). **Not installed/run against live Odoo here.**

## Signed-push endpoint (app)
- `app.routes/webhooks.bridge.tsx` `POST /webhooks/bridge`. `packages/sync/src/bridge/signed-push.ts`.
- `X-Shopify-Bridge-Shop/Timestamp/Nonce/Signature`; `v1=<hex HMAC-SHA256>`; `HMAC(secret, timestamp.nonce.rawBody)`; **constant-time**; **±5min**; **replay** `BridgeReplayStore`; unknown shop; shopId header==body; model+action+odooId; `redirect` n/a; no secrets logged. → `enqueueSyncJob(source=webhook, operation=create|update|delete, idempotencyKey...)`. Unknown model → 202. `E_BRIDGE_*`.
- **bridge secret**: `OdooConnection.bridgeSecretEnc`; `generateBridgeSecret`/`encryptBridgeSecret`/`decryptBridgeSecret`/`rotateBridgeSecretEnvelope` (`@shopify-odoo/odoo-client`, envelope `@shopify-odoo/crypto`). `bridgeModelToEntityType`, `bridgeActionToOperation`.
- Tests `signed-push.test.ts` (13); `secure-storage` pattern. 
- **Push is a latency hint; app re-reads Odoo source-of-truth; downstream job idempotent + replay-protected.** Fallback to `write_date` polling when module absent.

## Alerts wiring (X6 + §17)
- `packages/sync/src/alerts.ts` `AlertDispatcher`, `AlertEvent`, channels `email|slack|webhook|noop`, `MemoryAlertSender`, `WebhookAlertSender`, `SlackWebhookSender`, `EmailAlertSender` (**BLOCKED-HUMAN** no SMTP; records `E_ALERT_EMAIL_NOT_CONFIGURED`), `NoopAlertSender`, `AlertStore`, `MemoryAlertStore`; rule matching (events + minSeverity + enabled + shop + **global shopId=null**); **best-effort never breaks sync**; `E_ALERT_*`. signals `isFailureSpike`/`isQueueStuck`/`isWebhookLag`. 
- Prisma `Alert` + migration. `app/app/alerts.server.ts` `PrismaAlertStore` + `emitAlert` + `emitSyncFailureAlert`; **wired in `dispatchSyncJobPersisted` catch** (sync.failed/sync.dead_letter); reconciliation `reconciliation.gaps`>50 (§22.12) pattern; `ssrf.blocked`. No PII/secrets. Tests "alerts fire in drills".
- Reconciliation gap>50 wiring pattern + stuck-queue/webhook-lag evaluation provided; actual external delivery BLOCKED-HUMAN.

## Performance
`docs/PERFORMANCE.md`. Targets (not measured in sandbox): 50 orders/min/shop ×10; Odoo→Shopify latency polling vs companion; alerts; backpressure; Redis; expand-contract; 50k resumable; webhook exhaustion reconciliation; k6 plan. Honest.

## Known gaps
- Real email/Slack/webhook delivery needs operator creds (**BLOCKED-HUMAN**); email sender records intent.
- Load tests not run in sandbox; budgets are targets. 
- `Alert` channel `email`/`slack` require configured senders in app wiring.

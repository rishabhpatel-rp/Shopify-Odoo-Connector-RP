# Synco Capability Parity + UI/UX — Detailed Execution Plan (AI Handoff)


> **Audience:** Any engineer or AI agent with **zero prior chat context**.  
> **REQUIRED:** Follow tasks in order within each wave. Do not skip Wave A.  
> **Do NOT** copy Synco / OdooSyncO proprietary code, branding, copy, or assets (rule 0.6 in `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md`). Target = **public listing capability parity** + polished Polaris UX on **our** codebase.  
> **Do NOT** commit/push/deploy unless the human owner explicitly asks.

**Goal:** Turn this repo from a mostly-stub connector into a Synco-competitive Shopify↔Odoo app: jobs actually run, entities upsert idempotently, refunds/fulfillment/payouts work, catalog/stock/customers are safe, Admin UI is usable end-to-end.

**Branch:** Stay on `phase/1-skeleton` unless owner says otherwise (decision D-023 in `docs/DECISIONS.md`).

**Tech stack (locked):**
- Shopify GraphQL Admin API only, pin `2026-10` (`packages/shopify-client/src/api-version.ts`)
- React Router 7.18.x + Polaris web components (`s-*`) in `app/`
- Prisma + Postgres (`DATABASE_URL`, host port **5433** for local app-db)
- Redis queue (`REDIS_URL`) + `scripts/worker.ts`
- Odoo via `@shopify-odoo/odoo-client` (JSON-RPC 16–18, JSON-2 19+, XML-RPC)
- Vitest; `make verify` = lint + typecheck + unit + integration

**Locked product decisions:**
- App is **totally free** (D-011): no Shopify billing / app charges.
- UI = Polaris App Home v2 professional UX — **not** a visual clone of Synco.
- AI matching / NL rules = Wave E (deterministic first; optional LLM later behind flag).
- Scopes grow **only when feature ships** (`docs/SCOPES.md`).

**Companion docs (read before coding):**
| Doc | Why |
|---|---|
| `docs/PARITY_MATRIX.md` §7 | Runnable-vs-planned audit (source of truth for bugs) |
| `docs/ERROR_CODES.md` | All `E_*` codes |
| `docs/SCOPES.md` | When to add Shopify scopes |
| `docs/VERIFIED_FACTS.md` | External API facts + URLs |
| `docs/DECISIONS.md` | D-011 free app, D-012 no commit, D-023 same branch |
| `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md` | Flows 10.x, settings catalog §13 |
| `AGENTS.md` + `.cursor/rules/always-use-mcps.mdc` | MCP verify before Shopify GraphQL |

**After each task:** run the listed test command; after each wave: `make verify`. Update `docs/PARITY_MATRIX.md` §7 cell only when you have evidence.

---

## 0. Repo map (where things live)

```
Shopify-Odoo-Connector/
  app/                          # Shopify React Router app (workspace)
    app/                        # app source (nested)
      routes/                   # UI + webhook routes
      sync-runtime.server.ts    # handler registry + webhook dispatch + drainSyncOnce
      persistence.server.ts     # SyncJob / SyncLog / EntityLink helpers
      webhooks.runtime.server.ts# queue accessor getSyncQueue()
      shopify.server.ts         # authenticate.admin / unauthenticated.admin
      db.server.ts              # PrismaClient
    shopify.app.toml            # scopes + webhook subscriptions
  packages/
    sync/src/                   # handlers, webhook adapters, mapping, settings
    queue/src/                  # JobQueue, runWorker, drainQueue, Redis/memory
    odoo-client/src/            # connect, transports, diagnose, encrypt
    shopify-client/src/         # API version, graphqlRequest, requiresPlus
    core/src/                   # tenancy helpers
    crypto/src/                 # envelope encryption
  scripts/worker.ts             # long-running worker entrypoint
  prisma/schema.prisma          # Shop, Session, OdooConnection, SyncJob, EntityLink, SyncLog, …
  docs/                         # reports, parity, facts
```

**Important path note:** App runtime code is under `app/app/…`, not `app/routes/…` at repo root.

---

## 1. Current broken end-to-end flow (must understand)

```mermaid
flowchart LR
  WH[Shopify webhook /webhooks/sync] --> ENQ[enqueue Redis + SyncJob source=webhook]
  UI[Admin Sync now / Audit / Retry] --> DBOnly[SyncJob source=manual in Postgres ONLY]
  ENQ --> W[scripts/worker.ts]
  W -->|"if body.source !== webhook RETURN"| Drop[Job silently ignored]
  W --> Disp[dispatchWebhookJobPersisted]
  Disp --> Ord[orderHandler]
  Ord -->|"always odoo.create sale.order"| Dup[Duplicate orders]
  DBOnly -.->|never dequeued| Stuck[Pending forever]
```

### Bug inventory (implementer checklist)

| ID | Symptom | Exact location | Fix wave |
|---|---|---|---|
| B1 | Worker ignores non-webhook jobs | `scripts/worker.ts:21-24` | A |
| B2 | `drainSyncOnce` same filter | `app/app/sync-runtime.server.ts:130-133` | A |
| B3 | Manual sync only creates DB rows, no Redis enqueue | `app/app/routes/app.records.tsx:44-82` | A |
| B4 | Audit/retry/imports same pattern | `app.audit.tsx`, `app.logs.tsx`, `app.imports.tsx` | A |
| B5 | All `orders/*` → entity `order`; always create | `webhook-to-job.ts` + `handlers/orders.ts:~190` | B |
| B6 | No EntityLink lookup before order create | `orders.ts` | B |
| B7 | Refunds: raw webhook → expects `payload.lines` | `webhook-to-payload.ts:15` + `refunds.ts:105` | C1 |
| B8 | Fulfillment unreachable; fake FO GID | `fulfillment.ts`, no poller | C2 |
| B9 | Payout poll disabled; no scheduler | `settings.ts` payout + no poller script | C3 |
| B10 | Products create-only; N×N variants; delete→create | `handlers/products.ts` | D |
| B11 | Inventory writes all quants at location | `handlers/inventory.ts` | D |
| B12 | Customers partial; delete creates partner | `handlers/customers.ts` | D |
| B13 | B2B/metafields/lots/CRM registered but never enqueued | `sync-runtime.server.ts:31-34` + worker | A+E |
| B14 | Matching/rules/conflicts read-only UI | `app.matching.tsx` etc. | E+F |
| B15 | Scopes too narrow for Synco features | `app/shopify.app.toml:8` | C/E as features ship |

---

## 2. Target end-to-end flow

```mermaid
flowchart TB
  subgraph ingest [Ingest]
    WH[Webhooks HMAC verified]
    POL[Pollers: picking + payouts + inventory reconcile]
    UI[Admin: sync / audit / retry / import]
  end
  subgraph pipeline [Pipeline]
    ENQ["enqueueJob: Redis + SyncJob row"]
    WRK["worker: route by source"]
    DISP["dispatchSyncJobPersisted"]
    REG[EntityHandlerRegistry]
  end
  subgraph state [Durable state]
    EL[EntityLink shopifyGid↔odooId]
    LOG[SyncLog]
    MAP[Mappings + Settings + Rules]
  end
  WH --> ENQ
  POL --> ENQ
  UI --> ENQ
  ENQ --> WRK --> DISP --> REG
  MAP --> REG
  REG --> EL
  REG --> LOG
```

### Canonical queue job body (all sources)

Implement / standardize this shape in `packages/sync` (new file suggested: `packages/sync/src/job-body.ts`):

```ts
export type SyncJobSource = "webhook" | "reconciliation" | "manual" | "schedule";

export interface SyncQueueJobBody {
  source: SyncJobSource;
  entityType: string;          // product | order | refund | …
  entityId: string;            // Shopify GID or composite key
  direction: string;           // shopify_to_odoo | odoo_to_shopify | …
  payload: Record<string, unknown>;
  /** Present for webhooks */
  topic?: string;
  webhookId?: string;
  /** Prisma SyncJob.id when known */
  syncJobId?: string;
  /** Operation hint for orders etc. */
  operation?: string;          // create | update | cancel | paid | fulfill | delete | upsert
  triggeredAt?: string;
}
```

**Serialization key** (already used for webhooks): `` `${shopId}:${entityType}:${entityId}` `` — keep this for all sources so per-record ordering holds.

---

## 3. Environment prerequisites (before live tests)

Human / agent must have:

```bash
# Repo root
export DATABASE_URL=postgresql://…@localhost:5433/connector   # see .env
export REDIS_URL=redis://localhost:6379
export ENCRYPTION_MASTER_KEY=…   # required for OdooConnection decrypt
# app/.env must mirror DATABASE_URL / REDIS_URL / Shopify keys

sg docker -c "docker compose up -d app-db redis"
# Optional Odoo: make demo-env  (Odoo 16–19)

cd app && npx shopify app dev    # terminal 1 — tunnel + install
# from repo root:
npx tsx scripts/worker.ts        # terminal 2 — MUST run for sync
```

If Redis is missing, in-memory queue **does not** cross processes (webhook process ≠ worker process). **REDIS_URL is mandatory for real sync.**

---

# WAVE A — Make every job runnable (P0 — do first)

## Task A1: Introduce unified job dispatch API

**Files:**
- Create: `packages/sync/src/job-body.ts` (types above)
- Create: `packages/sync/src/dispatch-sync-job.ts`
- Modify: `packages/sync/src/index.ts` — export new symbols
- Modify: `app/app/sync-runtime.server.ts`
- Test: `packages/sync/src/dispatch-sync-job.test.ts`

**Interfaces:**

```ts
// Consumes
import type { EntityHandlerRegistry } from "./handler-registry.js";
import type { HandlerContext, SyncEntityType } from "./handlers/types.js";
import { adaptWebhookPayload } from "./webhook-to-payload.js";

export interface DispatchSyncDeps {
  registry: EntityHandlerRegistry;
  contextFactory: (shopId: string, entityType: SyncEntityType) => Promise<HandlerContext>;
}

export async function dispatchSyncJobBody(
  body: SyncQueueJobBody,
  shopId: string,
  deps: DispatchSyncDeps,
): Promise<{ ok: boolean; result?: HandlerResult }>
```

**Behavior:**
1. Resolve `entityType` as `SyncEntityType`.
2. Build handler payload:
   - If `source === "webhook"` and `topic` set → use existing `adaptWebhookPayload` (extend for refund in C1).
   - Else use `body.payload` as already-shaped handler payload (manual/schedule must pass shaped payload or raw + operation).
3. `registry.run(entityType, ctx, payload)`.
4. Return result; throw on hard failure so worker can nack.

- [ ] **A1.1** Write failing unit test: mock registry, call `dispatchSyncJobBody` with `source: "manual"`, assert handler invoked.
- [ ] **A1.2** Implement `dispatchSyncJobBody`.
- [ ] **A1.3** Refactor `dispatchWebhookJob` (if present) to call `dispatchSyncJobBody` so one code path.
- [ ] **A1.4** Run: `npx vitest run packages/sync/src/dispatch-sync-job.test.ts` → PASS.

---

## Task A2: Persist + enqueue helper used by all Admin routes

**Files:**
- Modify: `app/app/persistence.server.ts` — add `enqueueSyncJob`
- Modify: `app/app/webhooks.runtime.server.ts` — ensure `getSyncQueue()` exported
- Test: `app/app/persistence.enqueue.test.ts` OR unit in packages if easier with mocks

**Produces:**

```ts
export async function enqueueSyncJob(input: {
  shopId: string;
  entityType: string;
  entityId: string;
  direction: string;
  source: "manual" | "reconciliation" | "schedule" | "webhook";
  payload?: Record<string, unknown>;
  topic?: string;
  webhookId?: string;
  operation?: string;
  idempotencyKey: string;
}): Promise<{ syncJobId: string; queueJobId: string }>
```

**Implementation steps:**
1. Call existing `recordSyncJobPending` (or equivalent) to create/find SyncJob.
2. `const q = await getSyncQueue()`.
3. `await q.enqueue({ shopId, body: { …SyncQueueJobBody, syncJobId }, serializationKey: `${shopId}:${entityType}:${entityId}` })`.
4. Never create SyncJob without enqueue (except dry-run audit documentation jobs if intentionally deferred — prefer always enqueue).

- [ ] **A2.1** Implement `enqueueSyncJob`.
- [ ] **A2.2** Update webhook path (`webhooks.sync.tsx` / runtime) to use the same helper so webhook and manual share logic.
- [ ] **A2.3** Unit test: mock queue, assert `enqueue` called with `source: "manual"`.

---

## Task A3: Fix worker to process all sources

**Files:**
- Modify: `scripts/worker.ts`
- Modify: `app/app/sync-runtime.server.ts` — `drainSyncOnce` + new `dispatchSyncJobPersisted`

**Replace this (BUG):**

```ts
if (b?.source !== "webhook") return;
await dispatchWebhookJobPersisted(job.body as never, job.shopId, { registry: reg });
```

**With:**

```ts
await dispatchSyncJobPersisted(job.body as SyncQueueJobBody, job.shopId, { registry: reg });
```

Where `dispatchSyncJobPersisted`:
1. Ensures SyncJob row exists / marks running (`markSyncJobRunning`).
2. Calls `dispatchSyncJobBody`.
3. On success: `finishSyncJob(ok)`, `appendSyncLog`, `upsertEntityLink` with real odoo ids from result when available.
4. On failure: `finishSyncJob(false, msg)`, log, **rethrow** for nack/retry.

- [ ] **A3.1** Implement `dispatchSyncJobPersisted` for all sources.
- [ ] **A3.2** Update `scripts/worker.ts` — remove webhook-only filter.
- [ ] **A3.3** Update `drainSyncOnce` — same.
- [ ] **A3.4** Integration-style test with in-memory queue: enqueue manual job → `drainQueue` → SyncJob status completed (use test DB or mocked prisma if needed).

**AC:** With worker running + REDIS_URL, click Sync on `/app/records` → SyncJob leaves `pending` → `completed` or `failed` with SyncLog.

---

## Task A4: Wire Admin routes to `enqueueSyncJob`

**Files:**
- Modify: `app/app/routes/app.records.tsx` (replace `prisma.syncJob.create` / `createMany`)
- Modify: `app/app/routes/app.logs.tsx` (retry)
- Modify: `app/app/routes/app.audit.tsx` (start audit)
- Modify: `app/app/routes/app.imports.tsx` (when actions added)

**Pattern for records sync_one:**

```ts
await enqueueSyncJob({
  shopId,
  entityType: link.entityType,
  entityId: link.shopifyId,
  direction: "odoo_to_shopify", // or from settings
  source: "manual",
  payload: { direction: "odoo_to_shopify", shopifyGid: link.shopifyId, odooId: link.odooId },
  operation: "upsert",
  idempotencyKey: `manual:${shopId}:${link.entityType}:${link.shopifyId}:${Date.now()}`,
});
```

- [ ] **A4.1** records sync_one + sync_all use enqueue.
- [ ] **A4.2** logs retry enqueues failed job payload again.
- [ ] **A4.3** audit creates job `entityType: "audit"` **or** special handler — prefer dedicated `runAuditJob` invoked from worker when `entityType === "audit"` / payload `{ type: "audit" }` calling existing `AuditRunner` (packages/sync `audit-runner.ts`).
- [ ] **A4.4** Manual browser check or scripted: enqueue → worker → log line.

**Wave A exit criteria:**
- [ ] `make verify` PASS
- [ ] Document in `docs/PARITY_MATRIX.md` §7 row “Historical import / manual / retry” and “Read-only first-sync audit” updated when audit actually runs

---

# WAVE B — Order lifecycle (no duplicates)

## Task B1: Topic → operation mapping

**Files:**
- Modify: `packages/sync/src/webhook-to-job.ts`
- Modify: `packages/sync/src/webhook-to-payload.ts`
- Modify: `packages/sync/src/handlers/orders.ts` (+ types)
- Test: `packages/sync/src/handlers/orders.test.ts`
- Test: `packages/sync/src/webhook-to-payload.test.ts` (create if missing)

**Mapping table:**

| Topic | operation | Handler behavior |
|---|---|---|
| `orders/create` | `create` | Upsert SO (create if no link) |
| `orders/updated` | `update` | Update existing SO; create only if missing + setting allows |
| `orders/paid` | `paid` | Ensure SO + confirm + invoice + payment |
| `orders/cancelled` | `cancel` | Cancel SO if not delivered; else credit/return path |
| `orders/fulfilled` | `fulfill_note` | **Do not create SO**; optional no-op or enqueue fulfillment reconcile |

Put `operation` on `OrderSyncPayload` and on `SyncQueueJobBody.operation`.

- [ ] **B1.1** Extend `OrderSyncPayload` with `operation` and optional `shopifyOrderGid`.
- [ ] **B1.2** `orderPayloadFromWebhook` sets operation from topic (pass topic into adapter — change signature of `adaptWebhookPayload(entityType, raw, topic?)`).
- [ ] **B1.3** Tests for each topic → operation.

---

## Task B2: EntityLink-based order upsert

**Files:**
- Modify: `packages/sync/src/handlers/orders.ts`
- Modify: `app/app/sync-runtime.server.ts` — pass link loader or use odoo search by `client_order_ref` / stored link
- Modify: `app/app/persistence.server.ts` — `findEntityLink(shopId, entityType, shopifyGid)`

**Algorithm:**

```
gid = payload.shopifyOrderGid
link = findEntityLink(shopId, "order", gid)
if link?.odooId:
  if operation == cancel: cancel sale.order(link.odooId); return
  if operation == update or paid: write header/lines as allowed; then paid side-effects
  if operation == create: skip create (idempotent); maybe paid side-effects if paid
else:
  if operation == cancel: log + skip (nothing to cancel) OR create-then-cancel policy = skip
  create partner (match email) + sale.order + lines
  upsert EntityLink
  if paid or settings.triggerOn paid path: invoice + payment
```

**Critical:** Never call `odoo.create("sale.order")` when link exists.

Store `client_order_ref` = Shopify order name/GID for Odoo-side recovery if link missing.

- [ ] **B2.1** `findEntityLink` helper.
- [ ] **B2.2** Rewrite order handler create path to upsert.
- [ ] **B2.3** Test: two creates same GID → `writesApplied` create once (mock odoo.create call count === 1).
- [ ] **B2.4** Test: cancel with link → `write` state cancel / action_cancel, no create.

---

## Task B3: Paid → invoice + payment (idempotent)

**Files:** `packages/sync/src/handlers/orders.ts`, mappings via `ctx.mappings`

- Use tax/shipping/gateway mappings already loaded in `buildHandlerContext`.
- Invoice creation must be idempotent (search `account.move` by ref/invoice_origin before create).
- Payment register once; store payment id on link meta if needed.

- [ ] **B3.1** Guard invoice/payment with search-before-create.
- [ ] **B3.2** Unit tests with mocks.

**Wave B AC:** Fixture webhooks create → paid → updated → cancelled ⇒ one `sale.order` (cancelled), one invoice max when paid once.

---

# WAVE C — Refunds, fulfillment, payouts

## Task C1: Refund webhook adapter + credit notes

**Files:**
- Modify: `packages/sync/src/webhook-to-payload.ts` — add `case "refund":`
- Modify: `packages/sync/src/handlers/refunds.ts`
- Create fixture: `packages/sync/src/fixtures/refunds-create.webhook.json` (shape from Shopify docs: `refund_line_items`, `order_id`, `transactions`, `restock`)
- Test: `packages/sync/src/handlers/refunds.test.ts`

**Adapter mapping:**

```ts
function refundPayloadFromWebhook(raw: Record<string, unknown>): RefundSyncPayload {
  const items = Array.isArray(raw.refund_line_items) ? raw.refund_line_items : [];
  return {
    direction: "shopify_to_odoo",
    shopifyRefundGid: gid("Refund", raw) ?? undefined,
    shopifyOrderGid: raw.order_id != null ? `gid://shopify/Order/${raw.order_id}` : undefined,
    lines: items.map((li: any) => ({
      quantity: Number(li.quantity ?? 0),
      amount: String(li.subtotal ?? li.total_tax ?? "0"), // prefer line financial fields carefully
      restock: li.restock_type === "cancel" || li.restock_type === "return" || Boolean(li.restock),
      shopifyLineItemGid: li.line_item_id != null ? `gid://shopify/LineItem/${li.line_item_id}` : undefined,
    })),
    shippingRefund: /* from order_adjustments kind shipping_refund if present */,
    currencyCode: String(raw.currency ?? "USD"),
  };
}
```

Resolve `odooInvoiceId` / `odooSaleOrderId` via EntityLink on order before credit note.

- [ ] **C1.1** Adapter + unit test: raw fixture → `payload.lines.length > 0`.
- [ ] **C1.2** Handler no longer throws on Shopify shape.
- [ ] **C1.3** Credit note linked to invoice; restock creates return picking when setting on.
- [ ] **C1.4** `make verify` subset PASS.

---

## Task C2: Fulfillment Odoo→Shopify poller + real FO IDs

**Files:**
- Create: `scripts/pollers/fulfillment-poller.ts` (or `packages/sync/src/pollers/fulfillment.ts` + script)
- Modify: `packages/sync/src/handlers/fulfillment.ts` — remove fake GID fallback; fail with `E_MAPPING_*` if FO missing
- Modify: `packages/sync/src/handlers/fulfillment.ts` — read nested `userErrors` from mutation payload
- Modify: `app/shopify.app.toml` — add FO scopes when enabling (`read_merchant_managed_fulfillment_orders,write_merchant_managed_fulfillment_orders` at minimum)
- MCP: `shopify-dev_validate` the fulfillment mutation against 2026-10

**Poller algorithm:**
1. For each shop with OdooConnection status=ok and fulfillment enabled:
2. `searchRead stock.picking` domain `[("state","=","done"),("write_date",">=", cursor)]`
3. Map picking → Shopify order via EntityLink / `origin` / `sale_id`
4. Admin GraphQL: load `order { fulfillmentOrders(first:10) { nodes { id status } } }`
5. enqueue `source: "schedule", entityType: "fulfillment", payload: { odooPicking, fulfillmentOrderGids, tracking… }`

Persist cursor per shop (new Prisma model `SyncCursor` or Shop.settings JSON key `fulfillmentCursor`).

- [ ] **C2.1** Validate GraphQL mutation/query via MCP; record URL in `docs/VERIFIED_FACTS.md`.
- [ ] **C2.2** Fix handler nested userErrors + no fake GID.
- [ ] **C2.3** Implement poller + Makefile target `make poll-fulfillment`.
- [ ] **C2.4** Unit test handler with FO ids; integration optional with mocks.

---

## Task C3: Payout poller + journal

**Files:**
- Create: `scripts/pollers/payout-poller.ts`
- Modify: `packages/sync/src/handlers/payouts.ts` — accept full payout + balance transactions from fetch
- Modify: `packages/sync/src/settings.ts` — document enabling `payout.pollEnabled`
- Scopes: add `read_shopify_payments_payouts,read_shopify_payments_accounts` **only after owner confirms protected-data / payments approval**
- GraphQL already validated historically: `shopifyPaymentsAccount { payouts … }`

**Flow:**
1. If `settings.payout.enabled && pollEnabled` and scopes present:
2. Query payouts since cursor
3. For each payout GID not in EntityLink: enqueue schedule job with lines (fees, refunds, net)
4. Handler posts balanced `account.move` (existing `journalBalanced` helper in `packages/sync/src/currency.ts`)

- [ ] **C3.1** Poller + idempotent skip.
- [ ] **C3.2** Dry-run path in UI settings.
- [ ] **C3.3** Unit tests for journal lines with fees+refunds.

**Wave C AC:** Refund fixture works; fulfillment poller enqueues; payout dry-run shows balanced entry.

---

# WAVE D — Products, inventory, customers

## Task D1: Product upsert + delete policy

**Files:** `packages/sync/src/handlers/products.ts`, `mapping.ts`, `webhook-to-payload.ts`, tests

**Rules:**
1. Lookup EntityLink by product GID; else search Odoo by default_code/barcode.
2. If found → `write` template + variants (match variants by sku / attribute values); **do not** recreate all variants in a nested loop (fix N×N: plan writes once, apply once).
3. If `operation === delete` / topic products/delete → archive (`active=false`) or unlink per `settings.product.archiveOnUnlink`; **never create**.
4. Expand Shopify→Odoo and Odoo→Shopify field map: description_sale/body_html, barcode, weight, standard_price/cost, tags, images (Phase staged upload can be follow-up task D1b).

- [ ] **D1.1** Failing test for double sync → create called once.
- [ ] **D1.2** Fix variant loop.
- [ ] **D1.3** Delete/archive path.
- [ ] **D1.4** Extend mapping fields + tests.

---

## Task D2: Inventory safe writes + reconcile poller

**Files:** `packages/sync/src/handlers/inventory.ts`, new poller, location mappings

**Rules:**
1. Resolve `inventory_item_id` → product via EntityLink / SKU.
2. Resolve `location_id` → `stock.location` / warehouse via LocationMapping table/settings.
3. Domain for quant: `[("product_id","=",odooProductId),("location_id","=",odooLocationId)]` — **never** location-only.
4. Odoo→Shopify: scheduled levels push using verified inventory mutation (MCP validate `inventorySetQuantities` or current 2026-10 equivalent); honor compare guard field name after live VERIFY (record in VERIFIED_FACTS).

- [ ] **D2.1** Unit test: two products same location → only target product quant written.
- [ ] **D2.2** Implement mapping resolution.
- [ ] **D2.3** Inventory poller script.

---

## Task D3: Customers complete + delete safety

**Files:** `handlers/customers.ts`, `mapping.ts`, `webhook-to-payload.ts`

**Rules:**
1. Match: EntityLink → email (ilike) → phone → create.
2. Sync default + other addresses as child contacts or partner addresses per Odoo version fields_get.
3. Tags → category_id / comment as settings allow; VAT/company fields.
4. `customers/delete` → redact/archive partner; **never create**.
5. Honor privacy webhooks already stubbed.

- [ ] **D3.1** Tests for email match update.
- [ ] **D3.2** Delete topic test asserts no create.
- [ ] **D3.3** Address mapping tests.

**Wave D AC:** Second product webhook no duplicate template; inventory isolation; customer email upsert.

---

# WAVE E — Advanced Synco features

## Task E1: Mappings UI completeness

**Files:** `app/app/routes/app.mappings.tsx`, Prisma mapping models (extend if needed), `persistence.server.ts` `loadSyncMappings`

Tabs required: tax, payment/gateway, shipping/carrier, location↔warehouse, **journal**, **pricelist**, **custom fields**. Unmapped warnings list.

- [ ] Persist CRUD per tab.
- [ ] Handlers already consuming mappings must use new journals/pricelists.

## Task E2: Rules engine (deterministic)

**Files:** Create `packages/sync/src/rules/engine.ts`; wire into order handler before create; UI `app.rules.tsx`

JSON schema: conditions (and/or) + actions (skip, set warehouse, set team, hold).

- [ ] Unit test matrix include/exclude.
- [ ] UI load/save/test sample order JSON.

## Task E3: Product matching queue

**Files:** `packages/sync/src/matching/score.ts`; `app.matching.tsx`

Score: exact SKU > barcode > normalized title. Store MatchCandidate rows. Auto-link only if setting + high threshold.

## Task E4: Metafields / metaobjects reachable

- Enqueue on product sync when mappings exist; schedule reconcile.
- Prefer TOML `$app` definitions for app-owned data (`shopify.app.toml` metafield/metaobject blocks) per Shopify custom-data best practice.
- MCP validate mutations.

## Task E5: B2B (Plus-gated)

- Use `requiresPlus` from `packages/shopify-client/src/plans.ts`.
- Sync companies + locations; not bare `res.partner` only.
- Scopes `read_companies,write_companies` when enabling.

## Task E6: Historical import

- Shopify Bulk Operations JSONL for products/orders/customers.
- Resumable ImportRun model; `/app/imports` start/pause/resume/cancel enqueues schedule jobs processed by worker.
- `read_all_orders` only after approval for >60d.

## Task E7: Conflicts UI

- Detect hash mismatch on EntityLink; `/app/conflicts` choose master side and rewrite.

## Task E8: i18n en/es/de/fr

- Extract Admin strings to locale JSON; default en.

*(Sidekick / Events / POS / multi-store: Phase 10 — create stub tickets only after Waves A–D green; do not block.)*

---

# WAVE F — UI/UX upgrades (start in parallel with A)

## Design principles (Polaris only)

- Setup-first home: checklist with clear next action.
- Every action returns `s-banner` success/critical with `E_*` code when failed.
- Empty states explain **what to do next** (connect Odoo, run audit, map taxes).
- Status badges on records: synced / pending / error / unlinked.
- No Synco logos/colors/copy. No custom CSS framework unless owner provides brand tokens later.

## Task F1: Home dashboard `/app`

**File:** `app/app/routes/app._index.tsx`

Loader aggregates:
- OdooConnection status
- counts: pending jobs, failed jobs last 24h, EntityLink by entity
- checklist booleans: connected?, tax mapped?, audit run?, webhooks ok?

UI sections: Setup checklist → Health cards → Recent errors (link to logs).

Validate Polaris with shopify-dev MCP `polaris-app-home`.

## Task F2: Connection UX

**File:** `app/app/routes/app.connection.tsx`

After successful test, show smoke counts:
```ts
const partners = await transport.searchCount("res.partner", []);
const products = await transport.searchCount("product.template", []);
```
Display version, adapter, edition, enterprise gate note. Link to mappings if taxes missing.

## Task F3: Status / Logs / Records polish

- `/app/status`: queue depth (if Redis INFO or app counter), worker heartbeat (worker writes `WorkerHeartbeat` row or Redis key every 30s).
- `/app/logs`: filters + retry that calls `enqueueSyncJob`.
- `/app/records`: badges, deep links, bulk sync uses enqueue.

## Task F4: Nav IA

**File:** `app/app/routes/app.tsx`

Group links:
- Setup: Home, Connection, Settings, Mappings, Audit
- Sync: Status, Records, Logs, Imports
- Advanced: Matching, Rules, Conflicts

## Task F5: Browser verification

With `shopify app dev` live, use Browser MCP / Playwright:
1. Open app → checklist visible
2. Connection test against Docker Odoo
3. Run audit → job completes
4. Trigger test order → appears in Records/Logs without duplicate

---

# 4. Scopes rollout schedule

| Wave | Add to `shopify.app.toml` when shipping |
|---|---|
| C2 | `read_merchant_managed_fulfillment_orders,write_merchant_managed_fulfillment_orders` (+ assigned/third_party if needed) |
| C3 | `read_shopify_payments_payouts,read_shopify_payments_accounts` (approval) |
| E4 | `read_metaobjects,write_metaobjects` (+ definitions if runtime defs required) |
| E5 | `read_companies,write_companies` |
| E6 | `read_all_orders` (approval) for deep history |
| Optional | `read_draft_orders,write_draft_orders`, `read_returns,write_returns`, `read_checkouts`, markets/translations |

Update `docs/SCOPES.md` the same day as TOML.

---

# 5. Verification matrix (Definition of Done vs Synco listing)

Mark a row DONE only with evidence (test name, log snippet, or Browser MCP note). Update `docs/PARITY_MATRIX.md` §7.

| # | Capability | Evidence |
|---|---|---|
| 1 | Manual/audit/retry jobs run | Worker log + SyncJob completed |
| 2 | Order create/update/cancel/paid no dupes | Vitest + live/Docker |
| 3 | Refund → credit note | Fixture + Odoo move |
| 4 | Odoo picking → Shopify fulfillment + tracking | Poller + Admin FO |
| 5 | Payout → balanced journal | Poll dry-run then one post |
| 6 | Product upsert both ways | Second sync zero creates |
| 7 | Multi-location inventory safe | Quant domain includes product_id |
| 8 | Customers + addresses | Email match test |
| 9 | First-sync audit read-only | Write-spy / no EntityLink writes in dryRun |
| 10 | Historical import resumable | ImportRun states |
| 11 | Mappings/rules/matching usable | UI actions persist |
| 12 | Admin UX setup path | Browser walkthrough |
| 13 | `make verify` | Always green |

---

# 6. Suggested Makefile additions

```makefile
worker: ## run sync worker (requires REDIS_URL)
	npx tsx scripts/worker.ts

poll-fulfillment:
	npx tsx scripts/pollers/fulfillment-poller.ts

poll-payouts:
	npx tsx scripts/pollers/payout-poller.ts
```

---

# 7. Working rules for the implementing AI

1. **Read this file + PARITY_MATRIX §7** before each wave.
2. **TDD:** failing test → implement → pass for every handler bugfix.
3. **Shopify GraphQL:** `learn_shopify_api` → `search_docs_chunks` → `validate` before shipping new operations.
4. **Odoo fields:** `fields_get` / Docker against 16–19; never invent fields.
5. **Tenancy:** every query includes `shopId`.
6. **Secrets:** use `encryptOdooCredentials` / `redact`; never print API keys.
7. **Commits:** only when owner asks (D-012). When allowed, small commits per task.
8. **Honesty:** do not mark Synco parity DONE without live evidence.
9. **No proprietary Synco copying.**
10. After Wave A, stop and demo to owner before large Wave E AI work if owner wants checkpoint.

---

# 8. Execution order (strict)

```
A1 → A2 → A3 → A4 → (F1/F2 can start)
  → B1 → B2 → B3
  → C1 → C2 → C3
  → D1 → D2 → D3
  → E1 → E2 → E3 → E4 → E5 → E6 → E7 → E8
  → F3 → F4 → F5 continuous polish
```

**Estimated effort (human+AI):** Wave A 1–2 days; B 2–3 days; C 3–5 days; D 3–5 days; E 1–2 weeks; F ongoing. Full Synco listing parity including AI/i18n/B2B/import is a **multi-week** program, not a single session.

---

# 9. Handoff checklist for the next AI

Copy this into your first message to the next agent:

```
Implement docs/SYNCO_PARITY_EXECUTION_PLAN.md starting at Wave A Task A1.
Repo: Shopify-Odoo-Connector, branch phase/1-skeleton.
Do not commit unless I ask. Do not copy Synco code.
After each task run the listed tests; after each wave run make verify.
Update docs/PARITY_MATRIX.md §7 when a capability becomes runnable.
REDIS_URL required for worker. App code lives under app/app/.
```

---

*Generated 2026-12-02 for owner handoff. Source audit: `docs/PARITY_MATRIX.md` §7 + worker/handler code inspection. Mirror short form: `.cursor/plans/synco_parity_ux_plan_e3bff93c.plan.md`.*

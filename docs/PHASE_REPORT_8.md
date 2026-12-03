# Phase 8 report — Automation, imports, reports (Batch 6 scope: CSV reports + import resilience)

**Branch:** `phase/1-skeleton`. **Not committed.** `make verify` (lint + typecheck + unit + integration) **PASS**.

## What was built

### CSV reports (X5)
- `packages/sync/src/csv.ts` — RFC 4180 `toCsv`/`objectsToCsv`; quoting; CRLF; `Date`→ISO; null→empty; **formula-injection defense** (`= + - @ TAB CR` → `'` prefix); numbers/booleans.
- `packages/sync/src/reports.ts` — `syncJobsToCsv`, `syncLogsToCsv`, `entityLinksToCsv`, `conflictsToCsv`, `importRunsToCsv`, `countBy`, `summarize`, `csvResponseHeaders`. **Row count == input count; counts not re-derived ("reports match DB counts").** No secrets.
- App: `app.reports.tsx` + `app.reports.csv.tsx` (`GET /app/reports.csv?type=sync-jobs|sync-logs|entity-links|conflicts|imports`), `authenticate.admin`, **tenant-scoped by session shop**, `MAX_ROWS=50_000`. Nav added separately by app shell; route exists. `E_REPORT_UNKNOWN_TYPE`.
- Tests: `csv.test.ts`, `reports.test.ts`.

### Resumable historical import + import resilience (X10 + Phase 8)
- `packages/sync/src/import-runner.ts` — `ImportRun`-backed `processImport`, `createImportRun`, `pauseImport`, `resumeImport`, `cancelImport`, `ImportStore`, `MemoryImportStore`. **Checkpoint per item + per page; applied-id dedupe; no duplicate applies on resume; per-item failure isolation; pause/resume/cancel; tenant-scoped; `applied`/`processed` recount.** Concurrent Wave-E6 `processImport` integration exists app-side (`import-store.server`, `jsonlFetchPageFactory`, bulk ops); this adds the pure, testable core + durable `ImportRun` transitions.
- `app/app/prisma-import-store.server.ts` — `PrismaImportStore` (shop-scoped `ImportRun`).
- `app.imports.tsx` — start/pause/resume/cancel actions + durable list (in addition to sync-job imports).
- **Import resilience tests** `import-runner.test.ts` (9): completion; **kill mid-batch → resume → no duplicates**; replay no-op; per-item failure isolation; pause→resume; cancel inert; **multi-tenancy**; shopId required.
- `E_IMPORT_*`.

## Known gaps
- App-level `resume` flips durable state; a worker must call `processImport` with live `fetchPage`/`apply` (already provided app-side by concurrent Wave-E6 wiring; not load-tested live here).
- 50k-record resumable import **target** documented; not load-run in sandbox. CSV `MAX_ROWS=50_000`.

## Evidence
`npx vitest run packages/sync/src/csv.test.ts packages/sync/src/reports.test.ts packages/sync/src/import-runner.test.ts`; `make verify`.

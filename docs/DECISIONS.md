# Decisions & deviations (rule 0.9)

Record every deviation from `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md` with a reason. Dated.

## D-001 Pinned Shopify API version = `2026-10`
**Date 2026-11-30.** Rule 0.2 pin one version. `2026-10` = current latest **stable** (verified shopify.dev/docs/api/usage/versioning). Section 5.2 example Shopify MCP default `2026-10`. Bundled toolkit lists `2026-07` `latestVersion`, but live page + MCP + release schedule say `2026-10`; live wins. Constant `SHOPIFY_API_VERSION`. GraphQL Admin API only; REST Admin not used. Will bump quarterly via a one-line change + `shopify-dev_validate` re-check. 

## D-002 Odoo transports implemented without external XML-RPC dependency
**Date 2026-11-30.** `XmlRpcTransport` uses a small self-contained XML-RPC codec (scalars/arrays/structs/fault) instead of adding an `xmlrpc` npm package, reducing supply-chain surface. `JsonRpcTransport` + `Json2Transport` use `fetch`. (Section 6.1 still requires all three transports; satisfied.)

## D-003 Odoo adapter selection
**Date 2026-11-30.** `connect()` probes `GET /web/version`, picks **JSON-2 on major ≥19**, else **JSON-RPC**, XML-RPC fallback; version/edition/capabilities recorded. Section 6.1. Not hard-failing on auth so diagnostics can report exactly why (E_ODOO_AUTH / E_ODOO_API_BLOCKED).

## D-004 Phase-0 minimal DB instead of full Prisma model
**Date 2026-11-30.** `migrate` target + `prisma/schema.prisma` exist; `make setup` runs `prisma generate`. Minimal `Shop` model (multi-tenant `shopId`, rule 0.3) in Phase 0; **full section-7 model + migrations in Phase 3.** Phase 0 AC does not require DB. Prisma `migrate dev` needs Postgres + Docker (see B-DOCKER); not part of `make verify`.

## D-005 `make verify` does not require Docker/Postgres/Redis
**Date 2026-11-30.** In sandbox, Docker daemon blocked (B-DOCKER). Unit + integration run against **in-process mock Odoo**; lint + strict typecheck always. `make verify` is self-contained. `make demo-env`/`make check-odoo` require Docker (degrade with `BLOCKED-HUMAN` message). Live Odoo 16-19 runs documented in docs/BLOCKERS.md. 

## D-006 Phase-0 mock Odoo for tests + no proprietary copying
**Date 2026-11-30.** `tests/integration/mock-odoo.ts` implements documented Odoo JSON-RPC + JSON-2 + `/web/version` shapes for tests; real-Odoo contract tests (Testcontainers, section 16) in Phase 2/3. Nothing copied from OdooSyncO (rule 0.6 + user instruction); names are neutral (`@shopify-odoo/*`, `connector_api`).

## D-007 npm workspaces skeleton, Phase 0 minimal
**Date 2026-11-30.** Section 5.3 layout created; `app` + `packages/{core,shopify-client,odoo-client,sync,queue,crypto}` minimal; only `odoo-client` + `shopify-client` version pin implemented in Phase 0; rest Phase 1+. `SHOPIFY_API_VERSION` in `packages/shopify-client`. Root `tsconfig` project references; strict. 

## D-008 Secret/PII redaction
**Date 2026-11-30.** `packages/odoo-client/src/redact.ts` masks secrets + PII (emails/phones/names/addresses/VAT) and bearer tokens in logs/errors (rule 0.5). `.gitignore` excludes `.env`, `.env.*`, `.env.odoo`, `secrets/`. `.env.odoo` written git-ignored (section 5.2). Never log raw API keys/PII. Envelope encryption Phase 1/2 (`packages/crypto`).

## D-009 `npx tsc -b` + ESLint flat + Vitest; no comments in generated code
**Date 2026-11-30.** Code style per repo instructions; verification provenance recorded in docs/VERIFIED_FACTS.md, not inline comments.

## D-010 `make demo-env` uses docker-compose v1-compatible syntax
**Date 2026-11-30.** standalone `docker-compose` 1.29 present; `${DC}` overridable (`DC=docker\ compose make demo-env` for v2). Not merged apt/etc. Requires working Docker daemon.



## D-011 USER REQUIREMENT: app is TOTALLY FREE; no payment details; no billing; public app; no scope rejection
**Date 2026-11-30 (user instruction; highest authority over plan).** **Overrides section 15 (Plans) / B1/B2 + section 18 billing + `appSubscription*`.** No payment required, no app charges, no trial gating, no `/billing`, no Shopify-payment scope for app billing. **Public App Store app**; **minimal carefully-chosen scopes** (docs/SCOPES.md; only what's used; no unused/wildcard; protected data only with H3 approval; no `read_collections`/`write_collections`; no `read_all_orders`/payouts/protected scopes in base). Mandatory privacy webhooks + HMAC + session tokens + encryption + SSRF + uninstall cleanup + OWASP (docs/APP_REVIEW.md). H4/H5 human items re: payment N/A. 

## D-012 USER REQUIREMENT: no commit/push/deploy until owner asks
**Date 2026-11-30.** Section 0 protocol + user. Work on `phase/N-name`; `make verify`; reports; but **never `git commit`, `git push`, merge, or deploy** unless owner explicitly asks. (Remote `origin` set for convenience only.)

## D-013 USER REQUIREMENT: three project docs
**Date 2026-11-30.** `docs/PROJECT_INSTRUCTIONS.md` (all must-follow instructions), `docs/CHANGELOG.md` (one-by-one every change; what AI changed in git; append-only; largest), `docs/PROJECT_FLOW.md` (project flow whichever done). 

## D-014 USER REQUIREMENT: Odoo demo + Shopify connection shown
**Date 2026-11-30.** Non-technical user can't inspect Odoo; provide `make demo` self-contained Odoo↔Shopify demo + `docs/DEMO_ODOO_SHOPIFY.md`. Real `make demo-env` (Docker Odoo) + real Shopify connect documented; **no invented data; honest mock labeling when infra blocked** (B-DOCKER; no Shopify creds H1). 

## (To append in later phases)
D-xxx ... record deviations here.

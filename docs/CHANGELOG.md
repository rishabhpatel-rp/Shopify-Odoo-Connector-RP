# CHANGELOG — one-by-one every change (what AI changed in git)

**Append-only.** Newest at top. **No commits/pushes yet** (user requirement 4; pending owner approval). Branch `phase/0-environment`. This file + `docs/PROJECT_FLOW.md`. 

Format: `### [date] [phase] summary` then bullets `added/modified/removed path — what`.

---

## [2026-11-30] user requirements (cont.) + MCP rule + parallelism analysis

- **Req: always use MCPs; verify before output.** Created `.cursor/rules/always-use-mcps.mdc` (alwaysApply), `AGENTS.md`, appended `docs/PROJECT_INSTRUCTIONS.md` (-1). Shopify→`shopify-dev_*`+skill, **validate every GraphQL**; libraries→**context7**; Odoo→official docs+`fields_get`; `prisma_*`,`github_*`,`snyk_*`,`playwright_*`/`chrome-devtools_*`,`websearch`/`webfetch`,`filesystem_*`,`memory_*`,`task-master-ai_*`,`figma_*`,`sequential-thinking`. 
- **Answered phase-parallelism** (analysis; no code change) re §0.2 + §11 + req4 + **req1 no-billing (Phase-10 billing removed)**. 

## [2026-11-30] Phase 0 + user requirements 1–5

### User requirement incorporation
- **Req 1 free/no payment/careful scopes** → added `docs/SCOPES.md`, `docs/APP_REVIEW.md`; no billing; minimal verified scope set; recorded `docs/DECISIONS.md` D-011; corrected `read_collections` non-existence in `docs/VERIFIED_FACTS.md`.
- **Req 2 Odoo demo + show Shopify** → added `packages/sync/src/mapping.ts` (Odoo→Shopify mappers); `scripts/demo-odoo-shopify.ts`; `make demo`; `docs/DEMO_ODOO_SHOPIFY.md`; honest mock labeling (B-DOCKER + H1).
- **Req 3 public app / no scope rejection** → `docs/SCOPES.md`, `docs/APP_REVIEW.md`; scope verification.
- **Req 4 no commit/push/deploy/merge until asked** → enforced; recorded D-012.
- **Req 5 three docs** → added `docs/PROJECT_INSTRUCTIONS.md`, `docs/CHANGELOG.md` (this), `docs/PROJECT_FLOW.md`; recorded D-013.

### Phase 0 artifacts
- `git init`; remote `origin`=https://github.com/rishabhpatel-rp/Shopify-Odoo-Connector-RP.git; branch `phase/0-environment`. 
- `README.md` (overwritten + expanded). `Makefile` setup/dev/test/**verify**/lint/typecheck/**migrate**/migrate-deploy/**demo-env**/check-odoo/check-odoo-mock/**demo**/clean. `.gitignore`. `.env.example`, `.env.odoo.example`. 
- `package.json` root workspaces + scripts + devDeps (TS, Vitest, ESLint, Prettier, tsx, **prisma**, @prisma/client); `package-lock.json`. `tsconfig.json`, `tsconfig.base.json` (strict), `eslint.config.js` flat, `vitest.config.ts`, `vitest.integration.config.ts`. 
- `packages/core`, `packages/shopify-client`, `packages/odoo-client`, `packages/sync`, `packages/queue`, `packages/crypto`, `app` skeletons (§5.3). 
- `packages/shopify-client/src/api-version.ts` — **`SHOPIFY_API_VERSION="2026-10"`** + `SHOPIFY_GRAPHQL_PATH`. 
- `packages/odoo-client`: `types.ts`, `transport.ts`, **`json-rpc-transport.ts`**, **`json2-transport.ts`**, **`xml-rpc-transport.ts`**, `xmlrpc-codec.ts`, `http.ts`, `version.ts`, `detect.ts`, `redact.ts`, `index.ts`; **`OdooError` codes**. 
- `packages/sync/src/mapping.ts` + index. 
- `prisma/schema.prisma` skeleton `Shop` (`shopId`, rule 0.3). 
- `docker-compose.yml` §5.2 (app PG+Redis; **odoo16/17/18/19**+own PG; modules; demo; init+serve; volumes). `scripts/odoo/{bootstrap_api_key.py,bootstrap.sh,seed.sh,demo-env.sh,check-odoo.sh,counts.sh}`; `seeds/odoo/seed.py`. `scripts/odoo-searchread.ts`, `scripts/odoo-searchread.mock.ts`. 
- `.github/workflows/verify.yml`. `odoo_module/shopify_connector_bridge` placeholder (Phase 9). 
- `docs/{DECISIONS,VERIFIED_FACTS,BLOCKERS,PARITY_MATRIX}.md`, `docs/SCOPES.md`, `docs/APP_REVIEW.md`, `docs/DEMO_ODOO_SHOPIFY.md`, `docs/PROJECT_INSTRUCTIONS.md`, `docs/CHANGELOG.md`, `docs/PROJECT_FLOW.md`, `docs/PHASE_REPORT_0.md`. 

### Tests
- `packages/shopify-client/src/api-version.test.ts`; `packages/odoo-client/src/{version,xmlrpc-codec,redact}.test.ts`; `tests/integration/odoo-searchread.test.ts` + `tests/integration/mock-odoo.ts`. **18 tests; `make verify` green.**

### Verification (docs/VERIFIED_FACTS.md, 2026-11-30)
Shopify versioning `2026-10`, scopes, webhooks, topics, privacy, mutations, throttling, CLI template; Odoo 16–19, `/web/version`, JSON-2, JSON-RPC, XML-RPC, removal timeline, API keys, ORM, models, external-API plan; Docker images; reference app + competitors. 

### Git state
**Committed + pushed** `phase/0-environment` → `origin/phase/0-environment` (owner asked; req 4). README pre-existing (modified). **remote `main` unchanged; no merge; no deploy.** PR suggested by remote: `/pull/new/phase/0-environment`.

---
*(subsequent phases appended here; Phase 1+ not started pending 🛑 Phase-0 approval + req-4.)*

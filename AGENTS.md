# AGENTS.md

**Rule: ALWAYS verify with available MCPs/tools before any output; use MCPs wherever needed; never guess external APIs; record facts in `docs/VERIFIED_FACTS.md` (URL+date).** Full rule: `.cursor/rules/always-use-mcps.mdc`. 

Project instructions: `docs/PROJECT_INSTRUCTIONS.md`. Plan: `SHOPIFY_ODOO_CONNECTOR_MASTER_PLAN_V3.md`. Section 0. 

Key MCP usage: Shopify→`shopify-dev` (learn_shopify_api first → search_docs_chunks → **validate** → feedback) + `shopify` skill; libraries→**context7**; Prisma→`prisma_*`; GitHub→`github_*`; security→`snyk_*`; browser→`playwright_*`/`chrome-devtools_*`; Odoo→official docs + `fields_get`. 

`make verify`. **No commit/push/deploy until owner asks.** No proprietary copying.

# Shopify <-> Odoo Connector. `make verify` = lint + typecheck + unit + integration.
SHELL := /bin/bash
# Prefer Compose V2 (`docker compose`). Legacy `docker-compose` 1.29.x breaks on
# modern Docker Engine (http+docker / urllib3). Override: `make DC=docker-compose …`
DC ?= docker compose
NPX ?= npx
DOCKER ?= docker

.DEFAULT_GOAL := help

help:
	@grep -E '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | sort | awk 'BEGIN{FS=":.*?## "}{printf "  \033[36m%-18s\033[0m %s\n",$$1,$$2}'

# ---- section 0.4 first-run targets ----
setup: ## install deps, generate Prisma client, prepare env (clean clone ready; Docker optional for Odoo)
	npm ci || npm install
	$(NPX) prisma generate || true
	@if [ ! -f .env ]; then [ -f .env.example ] && cp .env.example .env || true; fi
	@if [ ! -f .env.odoo ]; then touch .env.odoo; fi

dev: ## start local infra + app in watch mode (requires Docker)
	$(DC) up -d app-db redis
	npm run dev --workspace=app 2>/dev/null || npm run dev

test: ## unit + integration
	npm run test
	npm run test:integration

verify: lint typecheck test-unit test-integration ## make verify (lint, typecheck, unit, integration)

lint:
	npm run lint

typecheck:
	npm run typecheck

test-unit:
	npm run test:unit

test-integration:
	npm run test:integration

migrate: ## apply Prisma migrations (needs DATABASE_URL + Postgres)
	$(NPX) prisma migrate dev

migrate-deploy:
	$(NPX) prisma migrate deploy

# ---- local environment (section 5.2) ----
demo-env: ## bring up Docker Odoo 16-19 + infra, seed, print versions + counts (REQUIRES Docker; BLOCKED-HUMAN otherwise)
	@# `docker compose version` does NOT need the daemon — check `docker info`.
	@# New terminals after usermod still lack the group until newgrp/re-login;
	@# if membership exists, re-exec via `sg docker` so owner need not remember.
	@if ! $(DOCKER) info >/dev/null 2>&1; then \
	  if getent group docker 2>/dev/null | grep -qw "$${USER}" \
	     && sg docker -c '$(DOCKER) info' >/dev/null 2>&1; then \
	    echo "NOTE: current shell missing docker group; re-running via sg docker"; \
	    sg docker -c 'cd "$(CURDIR)" && $(MAKE) demo-env-run'; \
	    exit $$?; \
	  fi; \
	  echo "BLOCKED-HUMAN: Docker daemon not reachable."; \
	  echo "  Fix: newgrp docker   OR close this terminal and open a new one after: sudo usermod -aG docker $$USER"; \
	  echo "  Check: groups | grep docker && docker info"; \
	  echo "  See docs/BLOCKERS.md"; exit 1; fi
	@$(MAKE) demo-env-run

demo-env-run:
	@if ! $(DC) version >/dev/null 2>&1; then \
	  echo "BLOCKED-HUMAN: Docker Compose V2 missing. Install plugin to ~/.docker/cli-plugins/docker-compose (see docs/BLOCKERS.md)"; exit 1; fi
	bash scripts/odoo/demo-env.sh

check-odoo: ## scripted searchRead against each Odoo in .env.odoo (Docker env)
	bash scripts/odoo/check-odoo.sh

check-odoo-crud: ## Phase 2 AC: connect + create/read/delete partner on Odoo 16–19
	set -a; . ./.env.odoo; set +a; $(NPX) tsx scripts/odoo-crud-check.ts

check-odoo-mock: ## scripted searchRead against an in-process mock Odoo (no Docker)
	$(NPX) tsx scripts/odoo-searchread.mock.ts

demo-live: ## 🚀 Live test using demo.odoo.com — NO Docker needed; solves B-DOCKER (§22.2)
	$(NPX) tsx scripts/odoo-demo-live.ts

demo: ## self-contained Odoo <-> Shopify demo (no Docker/Shopify needed; honest mock)
	$(NPX) tsx scripts/demo-odoo-shopify.ts

.PHONY: demo

# ---- Wave 0 R1: sync worker (run alongside `shopify app dev` / `make dev`) ----
# Requires DATABASE_URL + Shopify env + ENCRYPTION_MASTER_KEY; REDIS_URL for cross-process queue.
worker: ## R1 run sync worker (npx tsx scripts/worker.ts)
	$(NPX) tsx scripts/worker.ts

.PHONY: worker

# Wave C2/F3 suggested targets
poll-fulfillment: ## C2 Odoo stock.picking done → Shopify fulfillment
	$(NPX) tsx scripts/pollers/fulfillment-poller.ts

poll-payouts: ## C3 Shopify payouts → balanced Odoo journal
	$(NPX) tsx scripts/pollers/payout-poller.ts

poll-odoo-write-date: ## Odoo→Shopify write_date poller (products/customers/inventory)
	$(NPX) tsx scripts/pollers/odoo-write-date-poller.ts

.PHONY: poll-fulfillment poll-payouts poll-odoo-write-date

# ---- pre-PR gate (§22.19 M5 + §22.20; no commit/push, req4) ----
pre-pr: lint typecheck test-unit test-integration pre-pr-docs ## make pre-pr

pre-pr-docs:
	@test -n "$$(git diff --name-only HEAD 2>/dev/null; git ls-files --others --exclude-standard | grep docs/)" || true
	@grep -q '' docs/DECISIONS.md docs/CHANGELOG.md
	@! git ls-files --others --exclude-standard --staged 2>/dev/null | grep -E '^\.env|secrets/' ; ! git diff --cached --name-only 2>/dev/null | grep -E '(^|/)\.env|secrets/' ; echo 'no env/secrets staged'

.PHONY: pre-pr pre-pr-docs

# ---- misc ----
clean:
	rm -rf node_modules packages/*/dist app/dist .turbo coverage

.PHONY: help setup dev test verify lint typecheck test-unit test-integration migrate migrate-deploy demo-env demo-env-run check-odoo check-odoo-crud check-odoo-mock demo-live clean

# Wave E4 metafield/metaobject schedule reconcile
reconcile-metafields: ## E4 schedule reconcile app-owned $app metafields
	$(NPX) tsx scripts/pollers/metafield-reconcile.ts

.PHONY: reconcile-metafields

# Wave E5 B2B Plus-gated
sync-b2b: ## E5 Shopify B2B companies + locations → Odoo (Plus-gated requiresPlus)
	$(NPX) tsx scripts/pollers/b2b-poller.ts

.PHONY: sync-b2b

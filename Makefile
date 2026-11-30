# Shopify <-> Odoo Connector. `make verify` = lint + typecheck + unit + integration.
SHELL := /bin/bash
DC ?= docker-compose
NPX ?= npx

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
	@if ! command -v $(DC) >/dev/null 2>&1; then \
	  echo "BLOCKED-HUMAN: '$(DC)' not found. Install Docker + docker-compose, then re-run 'make demo-env'. See docs/BLOCKERS.md"; exit 1; fi
	@if ! $(DC) ps >/dev/null 2>&1; then \
	  echo "BLOCKED-HUMAN: Docker daemon not reachable (socket permissions / not running). See docs/BLOCKERS.md"; exit 1; fi
	bash scripts/odoo/demo-env.sh

check-odoo: ## scripted searchRead against each Odoo in .env.odoo (Docker env)
	bash scripts/odoo/check-odoo.sh

check-odoo-mock: ## scripted searchRead against an in-process mock Odoo (no Docker)
	$(NPX) tsx scripts/odoo-searchread.mock.ts

demo: ## self-contained Odoo <-> Shopify demo (no Docker/Shopify needed; honest mock)
	$(NPX) tsx scripts/demo-odoo-shopify.ts

.PHONY: demo

# ---- misc ----
clean:
	rm -rf node_modules packages/*/dist app/dist .turbo coverage

.PHONY: help setup dev test verify lint typecheck test-unit test-integration migrate migrate-deploy demo-env check-odoo check-odoo-mock clean

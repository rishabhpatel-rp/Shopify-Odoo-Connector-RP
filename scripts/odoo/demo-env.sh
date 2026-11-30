#!/usr/bin/env bash
# make demo-env: bring up local Odoo 16-19 + app infra, bootstrap API keys, seed, verify searchRead, print versions + counts.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DC="${DOCKER_COMPOSE:-docker-compose}"
cd "${ROOT}"

if ! command -v "${DC%% *}" >/dev/null 2>&1; then
  echo "BLOCKED-HUMAN: docker-compose not found; install Docker + docker-compose" >&2
  exit 1
fi

echo "== starting containers ==" >&2
${DC} up -d app-db redis

echo "== waiting for Odoo (init + serve) ==" >&2
${DC} up -d odoo16 odoo17 odoo18 odoo19

echo "== bootstrapping API keys ==" >&2
bash "${ROOT}/scripts/odoo/bootstrap.sh"

echo "== seeding ==" >&2
bash "${ROOT}/scripts/odoo/seed.sh"

echo "== verifying scripted searchRead per version ==" >&2
bash "${ROOT}/scripts/odoo/check-odoo.sh"

echo "== seeded record counts ==" >&2
bash "${ROOT}/scripts/odoo/counts.sh"

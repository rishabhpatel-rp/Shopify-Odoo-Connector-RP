#!/usr/bin/env bash
# make demo-env: bring up local Odoo 16-19 + app infra, bootstrap API keys, seed, verify searchRead, print versions + counts.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/odoo/_compose.sh
source "${ROOT}/scripts/odoo/_compose.sh"
cd "${ROOT}"

if ! docker info >/dev/null 2>&1; then
  echo "BLOCKED-HUMAN: Docker daemon not reachable. Run: newgrp docker  (after usermod). See docs/BLOCKERS.md" >&2
  exit 1
fi

echo "== starting containers ==" >&2
"${DC[@]}" up -d app-db redis

echo "== waiting for Odoo (init + serve) ==" >&2
"${DC[@]}" up -d odoo16 odoo17 odoo18 odoo19

echo "== bootstrapping API keys ==" >&2
bash "${ROOT}/scripts/odoo/bootstrap.sh"

echo "== seeding ==" >&2
bash "${ROOT}/scripts/odoo/seed.sh"

echo "== verifying scripted searchRead per version ==" >&2
bash "${ROOT}/scripts/odoo/check-odoo.sh"

echo "== seeded record counts ==" >&2
bash "${ROOT}/scripts/odoo/counts.sh"

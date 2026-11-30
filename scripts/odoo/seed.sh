#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DC="${DOCKER_COMPOSE:-docker-compose}"
seed_one() {
  local svc="$1" db="$2"
  "${DC}" -f "${ROOT}/docker-compose.yml" exec -T "${svc}" odoo shell -d "${db}" < "${ROOT}/seeds/odoo/seed.py"
}
seed_one odoo16 odoo16
seed_one odoo17 odoo17
seed_one odoo18 odoo18
seed_one odoo19 odoo19

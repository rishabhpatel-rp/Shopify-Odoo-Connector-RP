#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
# shellcheck source=scripts/odoo/_compose.sh
source "${ROOT}/scripts/odoo/_compose.sh"
seed_one() {
  local svc="$1" db="$2"
  echo "== seeding ${svc} / ${db} ==" >&2
  odoo_shell "${svc}" "${db}" < "${ROOT}/seeds/odoo/seed.py"
}
seed_one odoo16 odoo16
seed_one odoo17 odoo17
seed_one odoo18 odoo18
seed_one odoo19 odoo19

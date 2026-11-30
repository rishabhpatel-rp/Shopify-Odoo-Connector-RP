#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ROOT}/.env.odoo"

run_tsx() { (cd "${ROOT}" && npx tsx scripts/odoo-searchread.ts "$@"); }

check_one() {
  local label="$1"
  local url db user key
  url="$(grep "^${label}_ODOO_URL=" "${ENV_FILE}" 2>/dev/null | cut -d= -f2- || true)"
  db="$(grep "^${label}_ODOO_DB=" "${ENV_FILE}" 2>/dev/null | cut -d= -f2- || true)"
  user="$(grep "^${label}_ODOO_USERNAME=" "${ENV_FILE}" 2>/dev/null | cut -d= -f2- || true)"
  key="$(grep "^${label}_ODOO_API_KEY=" "${ENV_FILE}" 2>/dev/null | cut -d= -f2- || true)"
  run_tsx --label "${label}" --url "${url}" --db "${db}" --user "${user}" --key "${key}" --model res.partner
}

# Odoo 16/17/18 -> JSON-RPC (legacy RPC); Odoo 19 -> JSON-2. Adapter chosen by version detection.
check_one ODOO16
check_one ODOO17
check_one ODOO18
check_one ODOO19

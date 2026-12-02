#!/usr/bin/env bash
# Create API user + key on each Odoo, write git-ignored .env.odoo. Requires Docker.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
ENV_FILE="${ROOT}/.env.odoo"
# shellcheck source=scripts/odoo/_compose.sh
source "${ROOT}/scripts/odoo/_compose.sh"

: > "${ENV_FILE}"

bootstrap_one() {
  local svc="$1" port="$2" db="$3" label="$4"
  echo "== bootstrapping ${label} (${svc}:${port}) ==" >&2
  local out
  # stderr kept (odoo logs) but keys are parsed from stdout lines only
  out="$(odoo_shell "${svc}" "${db}" < "${ROOT}/scripts/odoo/bootstrap_api_key.py" 2>/dev/null || true)"
  local key user
  key="$(printf '%s\n' "${out}" | sed -n 's/^ODOO_API_KEY=//p' | tail -1)"
  user="$(printf '%s\n' "${out}" | sed -n 's/^CONNECTOR_API_USER=//p' | tail -1)"
  user="${user:-connector_api}"
  {
    echo "${label}_ODOO_URL=http://127.0.0.1:${port}"
    echo "${label}_ODOO_DB=${db}"
    echo "${label}_ODOO_USERNAME=${user}"
    echo "${label}_ODOO_API_KEY=${key}"
  } >> "${ENV_FILE}"
  if [ -z "${key}" ]; then
    echo "WARNING: no API key captured for ${label}; check: docker compose logs ${svc}" >&2
  fi
}

bootstrap_one odoo16 8016 odoo16 ODOO16
bootstrap_one odoo17 8017 odoo17 ODOO17
bootstrap_one odoo18 8018 odoo18 ODOO18
bootstrap_one odoo19 8019 odoo19 ODOO19

echo "wrote ${ENV_FILE} (git-ignored; contains secrets)" >&2

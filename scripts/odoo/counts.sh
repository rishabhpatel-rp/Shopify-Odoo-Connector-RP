#!/usr/bin/env bash
# Print seeded record counts per Odoo version. Requires Docker + bootstrapped .env.odoo.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DC="${DOCKER_COMPOSE:-docker-compose}"

count_one() {
  local svc="$1" db="$2" label="$3"
  echo "== ${label} (${svc}) =="
  "${DC}" -f "${ROOT}/docker-compose.yml" exec -T "${svc}" odoo shell -d "${db}" <<'PY'
env = env  # noqa
models = ["product.template","product.product","product.attribute","product.attribute.value","stock.warehouse","stock.location","account.tax","account.fiscal.position","product.pricelist","res.currency","delivery.carrier","stock.lot","res.partner","sale.order","account.move"]
for m in models:
    try:
        print("%s=%d" % (m, env[m].sudo().search_count([])))
    except Exception as e:
        print("%s=ERR:%s" % (m, e))
PY
}

count_one odoo16 odoo16 Odoo16
count_one odoo17 odoo17 Odoo17
count_one odoo18 odoo18 Odoo18
count_one odoo19 odoo19 Odoo19

# shellcheck shell=bash
# Shared Docker Compose resolver. Prefer V2 plugin (`docker compose`).
# Legacy `docker-compose` 1.29.x fails on modern Engine (http+docker / urllib3).
# Usage: source this file, then: "${DC[@]}" -f docker-compose.yml …
#
# odoo_shell <service> <db>  — run `odoo shell` with HOST/USER/PASSWORD from the
# container env. Plain `docker compose exec … odoo shell` bypasses the image
# entrypoint and tries a local Postgres socket (fails). Pass stdin as the script.

if [ -n "${DOCKER_COMPOSE:-}" ]; then
  # shellcheck disable=SC2206
  DC=(${DOCKER_COMPOSE})
elif docker compose version >/dev/null 2>&1; then
  DC=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  DC=(docker-compose)
else
  echo "BLOCKED-HUMAN: Docker Compose V2 missing. Install ~/.docker/cli-plugins/docker-compose — see docs/BLOCKERS.md" >&2
  exit 1
fi

odoo_shell() {
  local svc="$1" db="$2"
  # bash -lc so $HOST/$USER/$PASSWORD expand inside the container.
  "${DC[@]}" -f "${ROOT}/docker-compose.yml" exec -T "${svc}" \
    bash -lc "odoo shell -d '${db}' --db_host=\"\$HOST\" --db_user=\"\$USER\" --db_password=\"\$PASSWORD\""
}
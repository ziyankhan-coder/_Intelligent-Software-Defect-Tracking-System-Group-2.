#!/usr/bin/env bash
# Shared helpers for the BugFlow PostgreSQL backup / restore scripts (Nandhini, Week 7).
#
# Two ways to run, chosen by one variable:
#   Direct (psql / pg_dump installed on this machine):  DB_HOST=localhost DB_PORT=5432 ./ops/db_backup.sh
#   Inside Docker Compose (nothing installed locally):  DOCKER_SERVICE=db ./ops/db_backup.sh
# Defaults match docker-compose.yml.

DB_NAME="${DB_NAME:-bugflow_db}"
DB_USER="${DB_USER:-postgres}"
DB_PASSWORD="${DB_PASSWORD:-postgres}"
DB_HOST="${DB_HOST:-localhost}"
DB_PORT="${DB_PORT:-5432}"
DOCKER_SERVICE="${DOCKER_SERVICE:-}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"

# pg <tool> <args...>  - run a PostgreSQL client tool either locally or inside the compose service.
# Data goes through stdin/stdout, so dumps and restores never need a path inside the container.
pg() {
  local tool="$1"; shift
  if [[ -n "$DOCKER_SERVICE" ]]; then
    docker compose exec -T -e PGPASSWORD="$DB_PASSWORD" "$DOCKER_SERVICE" "$tool" -U "$DB_USER" "$@"
  else
    PGPASSWORD="$DB_PASSWORD" "$tool" -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" "$@"
  fi
}

# sql <database> <query>  - single value / rows, no headers or alignment
sql() { pg psql -d "$1" -v ON_ERROR_STOP=1 -At -c "$2"; }

die() { echo "ERROR: $*" >&2; exit 1; }

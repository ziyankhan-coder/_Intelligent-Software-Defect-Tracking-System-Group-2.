#!/usr/bin/env bash
# Restore a backup made by db_backup.sh.
#   ./ops/db_restore.sh backups/bugflow_db_20261207_101500.dump              restore into DB_NAME
#   ./ops/db_restore.sh backups/<file>.dump bugflow_db_scratch                restore into another database
# Restoring over a database that already has tables needs CONFIRM=yes (it replaces those tables).
set -euo pipefail
source "$(dirname "$0")/pg_common.sh"

dump="${1:-}"; target="${2:-$DB_NAME}"
[[ -n "$dump" && -f "$dump" ]] || die "usage: $0 <backup.dump> [target_database]"

if [[ -f "$dump.sha256" ]]; then
  ( cd "$(dirname "$dump")" && sha256sum -c "$(basename "$dump").sha256" >/dev/null ) || die "checksum mismatch: the backup file changed or is damaged"
  echo "Checksum OK"
fi

exists=$(sql postgres "SELECT 1 FROM pg_database WHERE datname='$target'")
if [[ -z "$exists" ]]; then
  echo "Creating database '$target'"
  pg createdb "$target"
else
  tables=$(sql "$target" "SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")
  if [[ "$tables" -gt 0 && "${CONFIRM:-}" != "yes" ]]; then
    die "'$target' already has $tables tables. Re-run with CONFIRM=yes to replace them."
  fi
fi

echo "Restoring into '$target' ..."
# --clean --if-exists drops each object before recreating it, so restoring over a damaged copy works.
pg pg_restore --clean --if-exists --no-owner --exit-on-error -d "$target" < "$dump"
echo "OK: restored $dump into $target"

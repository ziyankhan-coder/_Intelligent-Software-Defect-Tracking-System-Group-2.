#!/usr/bin/env bash
# Create a compressed, restorable backup of the BugFlow database.
#   ./ops/db_backup.sh            -> backups/bugflow_db_YYYYmmdd_HHMMSS.dump (+ .sha256)
set -euo pipefail
source "$(dirname "$0")/pg_common.sh"

mkdir -p "$BACKUP_DIR"
file="$BACKUP_DIR/${DB_NAME}_$(date +%Y%m%d_%H%M%S).dump"

echo "Backing up '$DB_NAME' ..."
# -Fc = custom format: compressed, and pg_restore can pick tables or reorder.
pg pg_dump -Fc --no-owner "$DB_NAME" > "$file"

# A backup you have not read back is not a backup: make sure the archive lists its contents.
entries=$(pg_restore --list "$file" 2>/dev/null | grep -c . || true)
[[ "$entries" -gt 10 ]] || { rm -f "$file"; die "backup looks empty or corrupt (only $entries entries)"; }

( cd "$BACKUP_DIR" && sha256sum "$(basename "$file")" > "$(basename "$file").sha256" )
echo "OK: $file ($(du -h "$file" | cut -f1), $entries archive entries)"

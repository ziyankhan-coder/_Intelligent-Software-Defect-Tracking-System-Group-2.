#!/usr/bin/env bash
# Disaster-recovery drill: back up, restore into a scratch database, prove the copy is identical, clean up.
#   ./ops/verify_backup_restore.sh
# Exit code 0 = every table's row count and the issue content checksum match.
set -euo pipefail
here="$(dirname "$0")"
source "$here/pg_common.sh"

scratch="${DB_NAME}_drill"
trap 'sql postgres "DROP DATABASE IF EXISTS \"$scratch\"" >/dev/null 2>&1 || true' EXIT

echo "== 1. Backup"
"$here/db_backup.sh" | tee /tmp/bf_backup.log
dump=$(sed -n 's/^OK: \([^ ]*\) .*/\1/p' /tmp/bf_backup.log | tail -1)

echo "== 2. Restore into scratch database '$scratch'"
sql postgres "DROP DATABASE IF EXISTS \"$scratch\"" >/dev/null
"$here/db_restore.sh" "$dump" "$scratch"

echo "== 3. Compare"
fail=0
tables=$(sql "$DB_NAME" "SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_type='BASE TABLE' ORDER BY 1")
for t in $tables; do
  a=$(sql "$DB_NAME" "SELECT count(*) FROM \"$t\"")
  b=$(sql "$scratch" "SELECT count(*) FROM \"$t\"")
  if [[ "$a" == "$b" ]]; then printf '  ok    %-40s %s rows\n' "$t" "$a"; else printf '  FAIL  %-40s source=%s restored=%s\n' "$t" "$a" "$b"; fail=1; fi
done

content="SELECT md5(coalesce(string_agg(id::text||'|'||title||'|'||status||'|'||severity, ',' ORDER BY id), '')) FROM issues_issue"
if [[ "$(sql "$DB_NAME" "$content")" == "$(sql "$scratch" "$content")" ]]; then
  echo "  ok    issue content checksum identical"
else
  echo "  FAIL  issue content checksum differs"; fail=1
fi

if [[ $fail -eq 0 ]]; then echo "RESULT: PASS - backup and restore verified"; else echo "RESULT: FAIL"; exit 1; fi

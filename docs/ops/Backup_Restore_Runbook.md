# BugFlow - PostgreSQL Backup and Recovery Runbook

**Owner:** Nandhini | **Tested:** 14 Dec 2026 against PostgreSQL 16 (direct mode). The Docker Compose mode uses the same commands inside the `db` container and was **not run** (no Docker in the test environment): run the drill once on a machine with Docker before the demo.

## Scripts (`ops/`)

| Script | Does |
|---|---|
| `db_backup.sh` | `pg_dump -Fc` to `backups/<db>_<timestamp>.dump`, checks the archive can be listed, writes a `.sha256` |
| `db_restore.sh <dump> [target_db]` | Verifies the checksum, creates the target if missing, `pg_restore --clean --if-exists`. Refuses to overwrite a database that has tables unless `CONFIRM=yes` |
| `verify_backup_restore.sh` | Drill: back up, restore into `<db>_drill`, compare every table's row count and an issue content checksum, drop the scratch database |

## Run it

Direct (PostgreSQL client tools installed):
```bash
export DB_HOST=localhost DB_PORT=5432 DB_NAME=bugflow_db DB_USER=postgres DB_PASSWORD=postgres
./ops/db_backup.sh
./ops/verify_backup_restore.sh          # expect: RESULT: PASS
```
Inside Docker Compose (service name from `docker-compose.yml`):
```bash
DOCKER_SERVICE=db ./ops/db_backup.sh
DOCKER_SERVICE=db ./ops/verify_backup_restore.sh
```

## Recover from a disaster
1. Stop the backend so nothing writes: `docker compose stop backend`
2. Pick the newest good file in `backups/`.
3. `CONFIRM=yes ./ops/db_restore.sh backups/<file>.dump`
4. `docker compose start backend`, then check: `python manage.py showmigrations` (none unapplied) and open the dashboard.

Backups made with `-Fc` restore into the same or a newer PostgreSQL major version. Keep at least the last 7 and copy them off the machine; a backup on the same disk does not survive a disk failure. Uploaded files live in the `media_data` volume and are **not** in the dump: back that volume up too.

## Test results (14 Dec 2026)

Data: seed data (5 users, 2 projects, 50 issues) plus comments, audit rows, notifications and a release.

| Test | Expected | Result |
|---|---|---|
| Backup | archive created, lists > 10 entries, checksum written | **Pass** (152 KB, 198 entries) |
| Restore into scratch database | all 19 tables identical | **Pass** (every row count equal) |
| Issue content checksum, source vs restored | identical | **Pass** |
| Disaster: delete all issues, drop `collab_issuecomment`, restore over the live database | data and the dropped table return | **Pass** (50 issues, 1 comment, 52 audit rows back) |
| Restore over a non-empty database without `CONFIRM=yes` | refused | **Pass** |
| Restore a file with one corrupted byte | rejected by checksum, nothing changed | **Pass** |
| Restore a missing file | clear usage message | **Pass** |
| App on restored database | `manage.py check` clean, 0 unapplied migrations, dashboard, history, CSV and PDF endpoints respond | **Pass** |
| Full Django test suite on PostgreSQL 16 | all pass | **Pass** (408 tests) |

Not tested: running inside Docker Compose; point-in-time recovery (needs WAL archiving, outside this project's scope); restoring an older dump onto a newer schema after more migrations.

# BugFlow - Milestone 4 QA Report (Nandhini's Week 7-8 tasks)

**Owner:** Nandhini | **Date:** 14 Dec 2026 | **Build:** `main` @ `585d00b` plus branch `feature/nandhini-m3-m4`

## 1. Result at a glance

| Metric | Result |
|---|---|
| Automated tests, SQLite (excluding `apps/ai_triage`) | **428 / 428 passed (100%)** |
| Automated tests, **PostgreSQL 16** (same suite) | **408 passed** (run before the last 15 UAT-script tests were added; see Section 3) |
| Backup / restore drill | **Pass** (details: `docs/ops/Backup_Restore_Runbook.md`) |
| UAT satisfaction (target >= 85%) | **Not yet measured: no testers have responded.** The kit and compile script are ready. |
| Open defects in Milestone 3-4 code | 0 |

## 2. Week 7 tasks

| Plan task | Status | Evidence |
|---|---|---|
| Coordinate and execute UAT across Developer, QA, Manager workflows (>= 85% satisfaction) | **Prepared, not executed.** UAT needs real testers; any scores I wrote would be invented. | `docs/uat/UAT_Plan.md` (20 scenarios), blank result templates, `ops/compile_uat.py` (15 tests) |
| Test PostgreSQL backup and recovery (`pg_dump` / `pg_restore`) in Docker | **Done on PostgreSQL 16 directly; Docker Compose mode written but not run** (no Docker in the test environment) | `ops/*.sh`, runbook with 9 test results |
| Compile UAT feedback, bug resolution metrics and test execution logs | **Tooling done; waiting for UAT data.** Test logs and metrics below are real. | `ops/compile_uat.py`, Section 3 |

## 3. Test execution log

| Suite | Tests | Passed | Where |
|---|---|---|---|
| Milestone 1 (auth, projects, issues, list, access control) | 169 | 169 | SQLite |
| Milestone 2 (comments, attachments, audit, merge, notifications, releases) | 162 | 162 | SQLite |
| Milestone 3 (exports, PDF, consistency, scorecard, contract) | 82 | 82 | SQLite |
| Milestone 4 (UAT compile script) | 15 | 15 | SQLite |
| Everything above | 428 | 428 | SQLite (100%) |
| Full suite on PostgreSQL 16 | 408 | 408 | PostgreSQL (before the UAT-script tests existed; those need no database) |

`apps/ai_triage` is excluded from every run: it needs NLTK data to start (finding N-M2-01); Naren's CI now downloads the data, but a fresh local setup still crashes. Its own tests have not been run by me.

## 4. Bug resolution metrics

| Set | Found | Resolved |
|---|---|---|
| Milestone 1 QA defects D-01 to D-08 | 8 | 8 (Ziyan, verified in the M1 report) |
| Milestone 2-3 defects found in my own code | 1 (wrong Postman / report paths, D-M3-01) | 1 |
| UAT defects | none logged yet | n/a |

## 5. Open items before submission

1. **Run UAT** (Section 2) with at least 6 people, after Ramya removes mock-data fallbacks (M3 report F-01, F-05).
2. Run `ops/verify_backup_restore.sh` once with `DOCKER_SERVICE=db` on a machine with Docker.
3. Run the cross-browser sheet in Chrome, Edge and Firefox.
4. Ziyan's `analytics_app`, `sprints_app`, state machine, health endpoint and Swagger are still missing from `main`; the final report and user guide mark these as pending.

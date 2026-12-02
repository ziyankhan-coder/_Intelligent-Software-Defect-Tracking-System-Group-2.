# BugFlow - Milestone 2 QA Report

**Owner:** Nandhini (Backend Support & QA Lead) | **Date:** 1 Dec 2026
**Branch:** `feature/nandhini-m2-collab` (on top of `main` with Ziyan's Week 1-2 RBAC merged)
**Scope:** Week 3-4 backend tasks in `apps/collab`: comments, attachments, audit trail, duplicate merge, notifications, release tagging, and a full regression of everything built so far.

## 1. Result at a glance

| Metric | Result |
|---|---|
| Regression suite (everything except `apps/ai_triage`, see N-M2-01) | **331 / 331 passed (100%)** |
| New Milestone 2 tests | 162 (comments/attachments 54, audit/merge 44, notifications/releases 64) |
| Existing tests (Milestone 1) still passing | 169 / 169 |
| Reliability target (>= 95%) | **Met** |
| Open defects in Milestone 2 code | 0 |
| Findings for the team | 5 (Section 5) |

## 2. What was delivered

| Task (plan) | Endpoints | Notes |
|---|---|---|
| Comments (Week 3) | `GET/POST /bugs/:id/comments/`, `PATCH/DELETE /comments/:id/` | One level of replies; only the author edits; author/Lead/Manager/Admin delete; edited flag; 5000-char limit |
| Attachments (Week 3) | `GET/POST /bugs/:id/attachments/`, `GET /attachments/:id/download/`, `DELETE /attachments/:id/` | 10 MB limit, extension allow-list, sanitized names, random stored names, downloaded as an attachment with `nosniff` |
| Automatic audit trail (Week 3) | `GET /bugs/:id/history/` | Django signals record actor, field, old value, new value; log is append-only and survives issue deletion |
| Duplicate merge (Week 3) | `POST /bugs/:id/merge/` | `{"duplicate_ids": [...]}` (this is the master) or `{"master_id": n}` (this is the duplicate); idempotent; same project only |
| Notifications (Week 4) | `GET /notifications/`, `PATCH /notifications/mark-read/`, `PATCH /notifications/:id/mark-read/`, `GET /notifications/unread-count/` | Triggered by assignment, status change, comments, merge and release publishing; the actor is never notified; `?unread=true` filter |
| Release tagging (Week 4) | `GET/POST /releases/`, `GET/PATCH/DELETE /releases/:id/`, `GET/POST /releases/:id/issues/`, `DELETE /releases/:id/issues/:issue_id/` | Version format `v1.0`, unique per project (case-insensitive); progress counts (total, closed, open, open critical, % complete); publishing stamps the date and notifies the team |

Existing files touched: `settings.py` (one middleware line so signals know the user), `urls.py` (one include), `seed_data.py` (flush also clears audit rows). Ziyan's `issues` app logic is not modified.

## 3. Test coverage (IDs in test names)

| Area | IDs | Highlights |
|---|---|---|
| Comments | CMT-xx | permissions by role, non-member 404, threading rules, edit/delete rules, length limits, pagination, no N+1 |
| Attachments | ATT-xx | size limit, blocked extensions (`.exe`, `.html`, `.svg`, double extension), path traversal names, empty file, download headers, file removed from disk on delete |
| Audit | AUD-xx | create/update/assign/status rows, one row per changed field, unchanged saves log nothing, actor captured via JWT, rows cannot be edited, history survives issue deletion, seed flush leaves no orphans |
| Merge | MRG-xx | both call styles, self-merge, cross-project, merging a duplicate into a duplicate, repeat merge, permissions, atomic on bad input |
| Notifications | NOT-xx | triggers, actor exclusion, own-only list, unread count, mark one/all/selected, other user's notification 404, 401 anonymous, no N+1 |
| Releases | REL-xx | create permissions, version validation, uniqueness, tagging rules (same project, atomic), untag, progress, publish stamping and one-time notification, cannot move project, delete keeps issues, no N+1 |

Run: `cd backend && pytest --ignore=apps/ai_triage`

## 4. Defects found in Milestone 2 code during testing

None remained open. Issues caught and fixed before this report: release list N+1 (annotated counts), comment list N+1 (prefetch), and download content type taken from the upload instead of the extension.

## 5. Findings and decisions for the team

| ID | Finding | Suggested owner / action |
|---|---|---|
| N-M2-01 | **`apps/ai_triage` imports NLTK data at start-up.** On a fresh machine or CI without the corpus, Django fails to start or tests fail on collection. `ai_triage/test_ai.py` is a script that pytest collects as a test. | Sreevarshini: download data lazily or in the Dockerfile; rename or move the script. I excluded the app from my run; its own tests still need a pass once this is fixed. |
| N-M2-02 | **Ziyan's state machine is not merged yet.** Status changes work and are audited and notified, but transition rules (e.g. OPEN to CLOSED) are not enforced by the model. | Ziyan: once merged, I will add transition tests (the audit and notification hooks need no change). |
| N-M2-03 | **Merge does not change the duplicate's status.** It sets `is_duplicate` and `duplicate_of`, writes audit rows and notifies. Closing the duplicate is left to the workflow. | Team decision: if you want auto-close, it is one line after the state machine lands. |
| N-M2-04 | **Audit limitation:** bulk operations (`QuerySet.update()`, `bulk_update`) bypass Django signals and would not be logged. | Everyone: use `save()` on single issues in views and tasks. |
| N-M2-05 | **Overlap with Naren's tasks:** media storage and upload limits (Docker volume, Nginx `client_max_body_size`) and Celery-based notifications. Mine are synchronous in-app notifications. | Naren: set Nginx upload limit to at least 10 MB and mount `MEDIA_ROOT`. Celery can wrap `notify_users()` later without API changes. |

Carried over from Milestone 1 (unchanged): N-01 to N-06 (debug defaults, password length, login rate limit, user list exposure, PostgreSQL run, frontend not yet testable).

## 6. Not covered yet

- PostgreSQL run (tests are on SQLite).
- Frontend flows for comments, uploads, notifications bell and release pages (manual checks once Ramya's UI calls these endpoints; use the new Postman folder meanwhile).
- Load and virus-scan testing of uploads.

## 7. Milestone 2 exit criteria

| Criterion | Status |
|---|---|
| Regression reliability >= 95% | **Met (100%, 331/331)** |
| Collaboration, audit, merge, notification and release APIs usable by the frontend | **Met** (Postman folder "Milestone 2" has all 26 requests) |
| No open Critical/High defects | **Met** |

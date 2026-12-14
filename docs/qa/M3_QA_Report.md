# BugFlow - Milestone 3 QA Report (Nandhini's Week 5-6 tasks)

**Owner:** Nandhini (Backend Support & QA Lead) | **Date:** 14 Dec 2026
**Build:** `main` @ `585d00b` plus branch `feature/nandhini-m3-m4`
**Scope:** CSV export, PDF quality report, data-consistency cross-check, Release Readiness Scorecard, Postman update, frontend/Postman contract checks.

## 1. Result at a glance

| Metric | Result |
|---|---|
| New Milestone 3 tests | 82 (exports 57, scorecard 20, contract 5) |
| All tests passing (SQLite, excluding `apps/ai_triage`) | see Milestone 4 report, Section 1 |
| Data consistency (dashboard vs report vs raw SQL) | **19 of 19 figures identical = 100%** (target >= 99%) |
| Open defects in Milestone 3 code | 0 |
| Findings for other owners | 5 (Section 5) |

## 2. What was delivered

| Plan task | Endpoint / file | Notes |
|---|---|---|
| Streaming CSV export (W5) | `GET /api/v1/analytics/export/csv/` | Streams in 500-row chunks (a 1,300-row test passes with no growth in queries); UTF-8 with BOM so Excel opens it; filters: project, status, severity, priority, type, assignee, reporter, module, created_after/before, unassigned, is_duplicate; `?report=summary` gives one row per project |
| PDF Project Quality Report (W5) | `GET /api/v1/analytics/report/pdf/` | ReportLab: KPIs, severity chart, status table, team fix rates, open critical bugs; same filters and visibility as the CSV |
| SQL vs dashboard cross-check (W5) | `test_m3_exports.py::TestConsistency` | Runs on every `pytest` |
| Release Readiness Scorecard (W6) | `GET /api/v1/releases/:id/readiness/` | verdict READY / AT_RISK / NOT_READY, score 0-100, QA pass rate, open critical bugs, checks list |
| Postman update (W6) | `docs/postman/BugFlow_API_Collection.json` | New "Milestone 3" folder; Milestone 2 paths corrected (Section 4) |
| Cross-browser testing (W6) | `docs/qa/Cross_Browser_Test_Sheet.md` | Sheet ready; **not executed** (Section 6) |

Existing files touched: `bugflow/urls.py` (one include), `requirements.txt` (reportlab, pypdf), `apps/collab/api_urls.py` (one route). New code lives in new files inside `apps/analytics` and `apps/collab`; Ziyan's analytics endpoints can share the `/api/v1/analytics/` prefix without conflict.

## 3. How the consistency check works

Every figure is compared three ways: the dashboard endpoint (`/bugs/summary/`), the report builder that feeds the PDF (`quality_data`), and a raw SQL `GROUP BY` that bypasses the ORM. The 19 figures are total, 5 severities, 7 statuses, 4 priorities, resolved and unassigned. Further tests prove the CSV row count, severity counts and status counts equal the dashboard, per project and for a non-manager user, and that fix rate and average fix time match hand-calculated values.

## 4. Defects found in my own earlier work

| ID | Finding | Fix |
|---|---|---|
| D-M3-01 | Milestone 2 Postman requests for editing/deleting a comment and downloading/deleting an attachment used `/comments/:id/` and `/attachments/:id/`. The real routes are `/bugs/:id/comments/:comment_id/` and `/bugs/:id/attachments/:attachment_id/`. The same wrong paths were in the M2 report table. | Corrected both. New tests `CTR-03/04` check every Postman request against Django's URL table so this cannot return. |

## 5. Findings for the team

| ID | Finding | Owner / action |
|---|---|---|
| F-01 | **The frontend does not call the Milestone 2 backend.** `frontend/src/api/collaboration.js` stores comments, attachments and activity in the browser's `localStorage`. Nothing a user does is saved on the server, so another user cannot see it. | Ramya: switch to `frontend/src/api/collabApi.js` (added in this branch; every path is verified by `CTR-01`). Needed before the demo. |
| F-02 | `analytics_app`, `sprints_app`, the workflow state machine, `/api/v1/admin/health/` and Swagger (`/api/docs/`, drf-spectacular) are not on `main` yet (models are placeholders). | Ziyan. Sprint summaries in the export, sprint completion in the scorecard and the Swagger export check wait on this. The scorecard reports sprint completion as `available: false`, not an invented number. |
| F-03 | The GitHub webhook receiver is not routed (`/api/v1/webhooks/github/` does not exist in `bugflow/urls.py`). The Postman request is marked PENDING. | Naren. |
| F-04 | `react-plotly.js` is not in `frontend/package.json`; there is no analytics dashboard, export button or notification bell yet. Plotly and download testing in three browsers cannot start. | Ramya. |
| F-05 | The frontend still runs on mock data in several places (`mocks/mockData.js`). | Ramya: remove the fallback before UAT, or testers will be testing fake data. |

## 6. Not covered

- **Cross-browser testing (Chrome, Edge, Firefox):** needs the three real browsers and a UI that has charts and downloads (F-04). The test sheet is ready; results must be filled in by a person with those browsers.
- Sprint summaries in exports and sprint completion in the scorecard (F-02).
- Webhook payload and live GitHub delivery tests (F-03, Naren's task).
- Load testing of the new endpoints (Naren's Locust run; the CSV query count is constant, see `CSV-17`).

## 7. Milestone 3 exit criteria (QA's part)

| Criterion | Status |
|---|---|
| Exports match the dashboard (>= 99%) | **Met (100%)** |
| CSV / PDF downloads respect access control | **Met** (developer sees member projects only, non-members get 404, bad filters 400) |
| Postman collection covers the new endpoints | **Met** for export, report and scorecard; webhook and analytics entries wait on F-02 / F-03 |

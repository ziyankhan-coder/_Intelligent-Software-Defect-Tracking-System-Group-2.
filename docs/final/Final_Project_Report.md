---
title: "BugFlow: Software Issue Tracking & Resolution Platform"
subtitle: "Infosys 8-Week Software Group Project - Final Report (DRAFT)"
author: "Team BugFlow: Ziyan (Backend Lead), Ramya (Frontend Lead), Sreevarshinii (AI & Smart Logic Lead), Naren (Integration & Test Lead), Nandhini (Backend Support & QA Lead)"
date: "December 2026"
---

> **Draft status.** Every `[TO FILL: ...]` mark is a fact only its owner can supply (final numbers, screenshots, decisions). Sections 1-4 and 8 are complete; Sections 5-7 describe what is on `main` and what Nandhini verified; teammates must confirm their own parts.

# 1. Abstract

BugFlow is a centralized platform where software teams report bugs, follow each one through a controlled lifecycle, collaborate on fixes, and measure software quality. It combines a Django REST API with a PostgreSQL database and a React interface, role-based access control, an audit trail of every change, AI assistance for triage, and exports and reports for managers. This report describes the problem, design, implementation, testing and results of the eight-week project.

# 2. Problem and objectives

Teams that track bugs in chat messages and spreadsheets lose history, assign work unfairly, and cannot tell whether a release is ready. BugFlow aims to:

1. Record every bug with severity, priority, status, owner and history.
2. Enforce who may see and change what (Admin, Manager, Developer, QA, and project roles).
3. Let people discuss and attach evidence on each bug.
4. Help triage with AI suggestions and duplicate handling.
5. Give managers metrics, exports, release tracking and a readiness check.
6. Be tested, secure, and recoverable.

# 3. Team and process

| Member | Role | Main responsibilities |
|---|---|---|
| Ziyan | Backend Lead | Data model, authentication, RBAC, workflow, sprints, analytics, system health |
| Ramya | Frontend Lead | React UI: dashboard, issues, bug page, Kanban, sprint planning, analytics views |
| Sreevarshinii | AI & Smart Logic Lead | Auto-classification, duplicate detection, developer recommendation |
| Naren | Integration & Test Lead | Docker, CI/CD, Celery, GitHub webhook, load testing, deployment |
| Nandhini | Backend Support & QA Lead | Collaboration APIs, audit trail, notifications, releases, exports, QA, UAT, documentation |

Work was split into four milestones over eight weeks (foundations; workflow and collaboration; analytics and integrations; optimization and finalization). Branches followed `feature/<name>-<task>`, every pull request was reviewed by a teammate before merging into `main`, and the team synchronised weekly.

# 4. System architecture

| Layer | Technology | Why |
|---|---|---|
| Frontend | React, Tailwind CSS, Vite, Plotly (planned for analytics) | Fast component UI, responsive layout, interactive charts |
| API | Django 5 and Django REST Framework | Mature, secure defaults, quick to build and test |
| Authentication | SimpleJWT (self-hosted tokens) | No external service; short-lived access tokens with refresh |
| Database | PostgreSQL (SQLite for local tests) | Relational integrity, indexing for large data |
| Background work | Celery with Redis | Notifications and periodic tasks outside the request |
| AI | scikit-learn TF-IDF, NLTK | Explainable, runs without a GPU or paid API |
| Delivery | Docker Compose, GitHub Actions | Same environment for everyone; tests on every push |

The backend is split into modular apps: `users`, `issues`, `collab` (projects, comments, files, audit, notifications, releases), `sprints`, `ai_triage` and `analytics`. Each app owns its models and URLs under `/api/v1/`.

# 5. Implementation

## 5.1 Database design

Main tables: `users_customuser`; `collab_project` and `collab_projectmembership` (user, project, role); `issues_issue`; `collab_issuecomment`; `collab_issueattachment`; `collab_auditlog`; `collab_notification`; `collab_release` and `collab_release_issues`. [TO FILL by Ziyan: ER diagram matching these tables plus sprint tables.]

Design choices worth noting: the audit log keeps a text copy of who and which ticket, so history survives deletions; a release can contain many issues and an issue can be in many releases; project keys (such as `BF`) form ticket numbers (`BF-12`).

## 5.2 Security and access control

- Roles: Admin and Manager see everything; Developers and QA see only projects they belong to; project roles Lead, Developer, QA, Viewer refine what they may do.
- Developers cannot close issues; QA, Managers and Admins can. Only Managers and Admins delete issues. Viewers are read-only.
- A user outside a project receives "not found" (404) rather than "forbidden", so the existence of a record is not revealed.
- Public registration always creates a Developer; a user cannot change their own role.
- File uploads: 10 MB limit, allow-listed extensions, sanitised names, random stored names, served as downloads with `nosniff`.
- CSV exports neutralise spreadsheet formulas (`=`, `+`, `-`, `@`) in cell text.
- The audit log is append-only.

## 5.3 Collaboration, audit and notifications (Milestone 2)

Threaded comments; file attachments; an automatic audit trail built on Django signals (who, which field, old value, new value) with the acting user supplied by middleware; a duplicate-merge API; in-app notifications for assignment, status change, comments, merges and releases; and release tagging with progress counts.

## 5.4 Reports, exports and release readiness (Milestone 3)

A streaming CSV export with the same filters as the issue list, a PDF Project Quality Report (totals, severity chart, status table, team fix rates, open critical bugs), and a Release Readiness Scorecard combining closed percentage, QA pass rate (from the audit trail), open critical bugs and reopened bugs into READY, AT RISK or NOT READY. Sprint completion is reserved in the scorecard and appears once sprint data exists.

## 5.5 AI assistance

[TO FILL by Sreevarshinii: TF-IDF duplicate detection method and measured accuracy, priority scoring formula, developer matching, acceptance tracking, fallback when text is empty.] On `main`, the AI endpoint `POST /api/v1/ai/analyze-draft/` suggests a category and severity for a bug draft.

## 5.6 Frontend

React screens: login, register, dashboard, issues, report bug, bug detail, backlog (sprint planning) and Kanban board. [TO FILL by Ramya: final screenshots, Plotly dashboards, notification bell, export buttons, and confirmation that all data comes from the live API.]

## 5.7 Integration and delivery

[TO FILL by Naren: Docker Compose services, GitHub Actions pipeline, Celery tasks, GitHub webhook with HMAC verification and commit parsing, production Nginx setup.]

# 6. Testing and quality assurance

## 6.1 Approach

Automated API tests (pytest and pytest-django) with a plan ID in every test name; defects written first as tests that assert the correct behaviour; regression run after each milestone; cross-checks of exports against the dashboard and raw SQL; contract tests that check every frontend and Postman URL against the real routes.

## 6.2 Results

| Milestone | Focus | Tests | Result |
|---|---|---|---|
| 1 | Authentication, projects, issues, list, access control | 169 | All passing; 8 defects found and fixed (2 critical privilege-escalation flaws among them) |
| 2 | Comments, files, audit, merge, notifications, releases | 162 | All passing |
| 3 | Exports, PDF, consistency, scorecard, contract | 82 | All passing; 19 of 19 compared figures identical across dashboard, report and raw SQL (100%) |
| 4 | UAT tooling | 15 | All passing |
| Total | | 428 | 428 passed (100%) |

The full suite was also run on PostgreSQL 16 (408 tests at that time, all passing). `apps/ai_triage` is excluded from these runs because it needs NLTK data to start; its own tests must be run and reported by its owner.

## 6.3 Defects found

Milestone 1 found 8 defects (two Critical: anyone could register as Admin or promote themselves; one High: issues of other projects could be read and edited). All were fixed and verified. Later work found and fixed one documentation path error. Open items are listed in Section 8.

## 6.4 Backup and recovery

A backup and restore procedure (`pg_dump` / `pg_restore`) was tested on PostgreSQL 16: the restored copy matched the original in all 19 tables and in an issue content checksum; restoring over a wiped database recovered all data; corrupted or missing backups were rejected. Docker Compose mode: [TO FILL: result of running the drill with `DOCKER_SERVICE=db`].

## 6.5 User acceptance testing

[TO FILL: after the UAT sessions, paste `docs/uat/UAT_Summary.md`: number of testers, scenario pass rate, satisfaction (target >= 85% of ratings at 4 or 5), defects logged and resolved.]

## 6.6 Performance

[TO FILL by Naren: Locust results (95th percentile under 300 ms), 50,000-issue stress test, pytest-cov coverage.] The CSV export streams in chunks and uses a constant number of queries regardless of size (verified by test).

# 7. Challenges and lessons

- A role-based design needs tests from day one: the two critical flaws in Milestone 1 were found by writing the tests first.
- Defining "correct" in a test before the feature exists (known defects as expected failures) kept problems visible instead of forgotten.
- Frontend and backend drift apart quickly: the frontend kept comments in browser storage while the backend API was already finished. Contract tests that compare frontend and Postman URLs to the real routes now catch this.
- Third-party data downloads (NLTK) break clean setups and CI; dependencies should be installed in the image, not at start-up.
- Team estimates of "done" need evidence: each deliverable here links to a test, a file or a run log.

# 8. Limitations and future work

| Item | Status |
|---|---|
| Workflow state machine does not yet block skipped stages on `main` | Ziyan |
| `analytics_app` trend endpoints, `sprints_app`, system health endpoint, Swagger documentation not yet on `main` | Ziyan |
| Sprint data in exports and the readiness scorecard | Waiting on sprints |
| GitHub webhook route not yet exposed | Naren |
| Notification bell, export buttons, release screens, Plotly dashboards in the UI | Ramya |
| Cross-browser testing (Chrome, Edge, Firefox) not yet run | Nandhini and team |
| UAT not yet run with real testers | Nandhini and team |
| Possible future work: email notifications, two-factor sign-in, mobile app, richer AI (embeddings) | Team |

# 9. Conclusion

BugFlow delivers a secure, tested core for issue tracking: controlled access, a complete history of changes, collaboration, notifications, releases, exports and a readiness check, backed by [428] automated tests and a verified recovery procedure. The remaining items above are integration and verification work, not design gaps.

# Appendix A: API summary

| Area | Endpoints |
|---|---|
| Authentication | `POST /api/v1/auth/register/`, `login/`, `token/refresh/`; `GET/PATCH /auth/me/`; `GET /auth/users/`; `PATCH /auth/users/:id/role/` |
| Projects | `GET/POST /projects/`, `GET/PATCH/DELETE /projects/:id/`, `GET/POST /projects/:id/members/`, `DELETE /projects/:id/members/:user_id/` |
| Issues | `GET/POST /bugs/`, `GET/PATCH/DELETE /bugs/:id/`, `GET /bugs/summary/` |
| Collaboration | `/bugs/:id/comments/`, `/bugs/:id/comments/:cid/`, `/bugs/:id/attachments/`, `/bugs/:id/attachments/:aid/`, `/bugs/:id/attachments/:aid/download/`, `GET /bugs/:id/history/`, `POST /bugs/:id/merge/` |
| Notifications | `GET /notifications/`, `GET /notifications/unread-count/`, `PATCH /notifications/mark-read/`, `PATCH /notifications/:id/mark-read/` |
| Releases | `/releases/`, `/releases/:id/`, `/releases/:id/issues/`, `/releases/:id/issues/:iid/`, `GET /releases/:id/readiness/` |
| Reports | `GET /analytics/export/csv/`, `GET /analytics/report/pdf/` |
| AI | `POST /ai/analyze-draft/` |

# Appendix B: Where the evidence is

`docs/qa/` (test plans and reports M1 to M4), `docs/ops/Backup_Restore_Runbook.md`, `docs/uat/`, `docs/guides/User_Guide.md`, `docs/postman/BugFlow_API_Collection.json`, `backend/apps/*/tests/`.

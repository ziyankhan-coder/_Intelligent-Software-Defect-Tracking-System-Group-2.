# BugFlow - Final Submission Package Checklist

Status as of 14 Dec 2026, checked against `main` @ `585d00b` plus Nandhini's branch. **Done** means the file exists and was opened and checked; **Missing** means it is not in the repo yet.

| # | Item | Owner | Status | Where / note |
|---|---|---|---|---|
| 1 | Source code, tagged `v1.0.0` | Ziyan | Pending | Tag after all merges and debug-log cleanup |
| 2 | Swagger / OpenAPI reference at `/api/docs/` | Ziyan | **Missing** | `drf-spectacular` is not installed or routed; export the schema (`manage.py spectacular --file docs/api/openapi.yml`) and link it |
| 3 | Postman collection | Nandhini | Done | `docs/postman/BugFlow_API_Collection.json`; every request is checked against the real routes by `test_m3_contract.py`. Webhook request is PENDING Naren; analytics trend endpoints wait on Ziyan |
| 4 | Role-Based User Guide | Nandhini | Done (draft) | `docs/guides/User_Guide.md`; update the *(coming)* notes once screens exist |
| 5 | Final project report (PDF) | Nandhini | Done (draft) | `docs/final/Final_Project_Report.pdf`; fill every `[TO FILL]` mark |
| 6 | QA reports M1 to M4 and test plans | Nandhini | Done | `docs/qa/` |
| 7 | UAT summary with scores | Nandhini | **Waiting for testers** | `docs/uat/`; run the sessions, then `ops/compile_uat.py` |
| 8 | Backup and recovery procedure and test | Nandhini | Done (direct mode) | `docs/ops/Backup_Restore_Runbook.md`; Docker mode still to run |
| 9 | ER diagram and backend architecture document | Ziyan | Pending | Must match the real tables (list in the report, Section 5) |
| 10 | Deployment and DevOps guide | Naren | Pending | Docker setup, environment variables, GitHub webhook setup |
| 11 | Performance and load benchmark report (p95 < 300 ms, 50k issues, coverage) | Naren | Pending | Locust results and `pytest-cov` output |
| 12 | AI triage technical write-up | Sreevarshinii | Pending | TF-IDF, priority formula, acceptance tracking |
| 13 | Annotated UI screenshots for the manual | Ramya | Pending | Dashboard, bug form, Kanban, analytics |
| 14 | Cross-browser results | Nandhini + anyone with the 3 browsers | **Not run** | `docs/qa/Cross_Browser_Test_Sheet.md` |
| 15 | Presentation and rehearsal notes | Nandhini | Done (plan) | `docs/final/Presentation_Rehearsal_Plan.md` |

**Blocking items before submission:** 2 (Swagger), 7 (UAT), and the frontend still using browser-local storage for comments, files and history instead of the backend (`M3_QA_Report.md` F-01).

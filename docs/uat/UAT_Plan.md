# BugFlow - User Acceptance Testing (UAT) Plan

**Coordinator:** Nandhini | **Target:** at least 85% of ratings are "satisfied" (4 or 5 out of 5)
**Who:** real people doing real tasks, not the team that built it. Suggested: 2-3 Developers, 2 QA testers, 1-2 Managers (about 6-8 people; classmates and the team lead are fine).
**When:** one 45-minute session per tester, then one day to fix, then retest the failures.

## 1. Before the session
- Backend and frontend running against the **real backend** (no mock data), with `python manage.py seed_data --flush` loaded. Every seed user's password is `BugFlow@2026`.
- Give each tester their login, this plan, and the shared results sheet (`templates/uat_results.csv`).
- Do **not** coach during the session. Write down where they hesitate; that is data.

## 2. Accounts
| Role | Seed user | Can do |
|---|---|---|
| Manager | `manager` (or any MANAGER seed user) | everything in their projects, create releases, exports, reports |
| Developer | `dev1` / `dev2` | work on issues in their projects; cannot close issues |
| QA | `qa1` | report bugs, verify fixes and close them, merge duplicates |

## 3. Scenarios
Mark each: **Result** PASS / FAIL / BLOCKED (could not do it), **Ease** 1-5 (1 = very hard), **Satisfaction** 1-5 (1 = very unhappy).

### Developer
| ID | Task | Expected result |
|---|---|---|
| D1 | Log in and find the bugs assigned to you | Your assigned bugs are shown; other projects' bugs are not |
| D2 | Open a bug, read the details and the history | Description, reproduction steps and activity timeline visible |
| D3 | Move a bug to In Progress, then to Code Review | Status changes; the change appears in the activity timeline |
| D4 | Add a comment and reply to a teammate's comment | Both appear immediately and stay after refresh |
| D5 | Attach a screenshot (.png) and a log (.txt) | Both listed; screenshot previews; both download |
| D6 | Try to close a bug yourself | Blocked with a clear message (only QA / Manager close) |
| D7 | Check your notification bell after a teammate assigns you a bug | Unread badge shows; "Mark all as read" clears it |

### QA tester
| ID | Task | Expected result |
|---|---|---|
| Q1 | Report a new bug with steps and a screenshot | Saved; appears in the list with the right ticket key |
| Q2 | While describing a bug, check the AI suggestion | A suggested category and severity appear; you can accept or change them |
| Q3 | Merge a duplicate bug into the original | Duplicate is marked and links to the master |
| Q4 | Verify a bug in QA Testing and close it | Status becomes Closed; closing time is recorded |
| Q5 | Reopen a bug that still fails | Status Reopened; assignee is notified |
| Q6 | Search by ticket key (e.g. `BF-12`), filter by severity, sort by severity | Correct rows; Critical sorts above High |

### Manager
| ID | Task | Expected result |
|---|---|---|
| M1 | Open the dashboard and read the totals | Numbers match the Issues table |
| M2 | Plan work: move backlog bugs into a sprint, start it | Sprint starts; bugs appear on the Kanban board |
| M3 | Move a card on the Kanban board | Card moves and the status is saved |
| M4 | Create release `v1.0`, tag bugs, open its readiness scorecard | Progress, open critical bugs and a READY / AT_RISK / NOT_READY verdict |
| M5 | Download the bug list as CSV and open it in Excel | Columns are correct; non-English text is readable |
| M6 | Download the PDF quality report | Opens; totals match the dashboard |
| M7 | Check a project you are not in, by changing the URL | "Not found"; nothing leaks |

## 4. Reporting problems found
Log each problem in `templates/uat_defects.csv` (id, who, scenario, severity Critical / High / Medium / Low, summary, status, dates). Severity: Critical = cannot finish the task or data is wrong or exposed; High = task works but badly; Medium = confusing; Low = cosmetic.

## 5. Compile the results
```bash
python ops/compile_uat.py docs/uat/templates/uat_results.csv docs/uat/templates/uat_defects.csv -o docs/uat/UAT_Summary.md
```
- **Satisfaction** = share of all ratings (Ease and Satisfaction) that are 4 or 5. **This is the figure compared with the 85% target.**
- Also reported: pass rate per scenario and role, defects logged / resolved, average days to resolve, open defects by severity.
- The script lists any row it cannot use (missing tester, rating outside 1-5, and so on). Those rows are **not** counted, so fix them and recompile.

## 6. After the session
1. Fix Critical and High problems, then retest the failed scenarios with the same testers (add new rows; do not overwrite old ones).
2. Recompile. Attach `UAT_Summary.md`, the two CSV files and the test logs (`pytest` output and `docs/qa/*`) to the final submission.

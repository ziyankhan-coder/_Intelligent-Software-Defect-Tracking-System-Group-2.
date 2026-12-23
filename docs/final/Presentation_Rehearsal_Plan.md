# BugFlow - Final Presentation Rehearsal Plan

**Lead:** Nandhini | **Length:** 30 minutes presentation + 10 minutes questions | **Rehearsals:** two full run-throughs, the second with a timer and no stopping

## 1. Running order
| # | Presenter | Part | Minutes |
|---|---|---|---|
| 1 | Nandhini | Problem, team and the 4-milestone journey (opening) | 3 |
| 2 | Ziyan | Backend architecture, RBAC security, workflow state machine | 6 |
| 3 | Ramya | Frontend: dashboard, bug page, Sprint Kanban board, Plotly dashboards | 6 |
| 4 | Sreevarshinii | AI: duplicate detection, auto-prioritisation, smart assignment | 5 |
| 5 | Naren | CI/CD, Docker, live GitHub commit-to-bug sync, load results | 5 |
| 6 | Nandhini | Quality: tests, UAT results, exports and reports, backup drill; close | 5 |

Each person says what they built, shows it working, then names one thing they would improve. Nobody reads slides aloud.

## 2. One demo story (use the seed data, same login every rehearsal)
1. QA reports a bug and the AI suggests severity (Sreevarshinii).
2. A Manager triages it and assigns it; the developer gets a notification (Ziyan, Nandhini).
3. Developer comments and attaches a log; the History tab shows every change (Ramya, Nandhini).
4. Moves through the state machine; a GitHub commit saying `Fixes #B-...` moves it to QA Testing (Naren).
5. QA closes it; the board and dashboard update.
6. Manager tags it to release v1.0, opens the readiness scorecard, downloads the CSV and PDF report (Nandhini).

## 3. Before every run (pre-flight, 10 minutes)
- [ ] `docker compose up` clean start; `python manage.py migrate`; `python manage.py seed_data --flush`
- [ ] Frontend uses the real backend (no mock-data banner or localStorage fallback)
- [ ] Log in as manager, developer, QA in three browser profiles
- [ ] GitHub webhook reachable (or recorded video ready as backup)
- [ ] `pytest --ignore=apps/ai_triage` green; latest numbers on the QA slide
- [ ] Projector resolution tested; browser zoom 100%; notifications off; fonts and charts load offline
- [ ] Backup plan ready: screen recording of the whole demo story, and screenshots of each step

## 4. Rehearsal feedback (fill in after each run)
| Run | Total time | Slides over time | Demo step that failed | Question we could not answer | Fix owner |
|---|---|---|---|---|---|
| 1 | | | | | |
| 2 | | | | | |

## 5. Likely questions and who answers
| Question | Answer by |
|---|---|
| Why Django + React and PostgreSQL? | Ziyan |
| How do you stop a developer closing bugs or reading other projects? | Ziyan / Nandhini (tests SEC-01 to SEC-08) |
| How accurate is duplicate detection? What if the text is empty? | Sreevarshinii |
| What happens when GitHub sends a forged webhook? | Naren (HMAC check) |
| How did you test it? What is the pass rate? | Nandhini |
| How did users rate it (UAT)? | Nandhini |
| What if the database is lost? | Nandhini (backup drill) |
| What would you do with another month? | Everyone: one sentence each |

## 6. Roles on the day
Timekeeper: Naren. Slide clicker and screen sharing: Ramya. Demo driver: whoever presents that part. Note-taker for questions: Ziyan. Backup laptop: Sreevarshinii.

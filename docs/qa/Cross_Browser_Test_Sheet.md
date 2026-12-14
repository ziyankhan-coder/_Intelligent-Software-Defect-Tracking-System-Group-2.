# BugFlow - Cross-Browser Test Sheet (Chrome, Edge, Firefox)

**Status:** ready to run; not yet executed. Needs the three browsers and the frontend connected to the real backend (see `M3_QA_Report.md` F-01, F-04, F-05).
**Setup:** `python manage.py seed_data`, start backend and `npm run dev`, log in as a manager (`BugFlow@2026` for all seed users). Use the latest stable version of each browser and record it.
**Screen sizes:** desktop 1920x1080, laptop 1366x768, tablet 768x1024, phone 390x844 (DevTools device toolbar: Ctrl+Shift+M in Chrome / Edge, Ctrl+Shift+M in Firefox).

Mark each cell **P** (pass), **F** (fail, add a note below) or **N/A**.

| # | Check | Chrome | Edge | Firefox |
|---|---|---|---|---|
| 1 | Login and logout; wrong password shows an error | | | |
| 2 | Dashboard summary cards match the Issues table counts | | | |
| 3 | Issues table: search, filters, sort by severity, paging | | | |
| 4 | Report a bug with every field; with only required fields | | | |
| 5 | Bug detail: add a comment, reply, edit own comment | | | |
| 6 | Upload a screenshot (.png) and a log (.txt); preview and download | | | |
| 7 | Upload a 10 MB+ file and an `.exe`: clear error message | | | |
| 8 | Activity timeline shows the status change you just made | | | |
| 9 | Notification bell: unread badge, Mark all as read | | | |
| 10 | Kanban board: move a card; assignee avatar and priority badge visible | | | |
| 11 | Plotly charts render: severity donut, 30-day trend line, category bars | | | |
| 12 | Chart hover tooltips and legend click work | | | |
| 13 | Export CSV: file downloads, opens in Excel with correct columns and accents | | | |
| 14 | Export PDF: file downloads and opens, chart and tables visible | | | |
| 15 | Download buttons show a spinner and recover from an error | | | |
| 16 | Layout at 1366, 768 and 390 px wide: no horizontal scroll, nothing cut off | | | |
| 17 | Browser Back after logout shows no protected data | | | |
| 18 | Browser console has no red errors on each page | | | |

**Browser versions used:** Chrome ____  Edge ____  Firefox ____  **Tester / date:** ____

**Failures**

| Check # | Browser | Size | What happened | Screenshot |
|---|---|---|---|---|
| | | | | |

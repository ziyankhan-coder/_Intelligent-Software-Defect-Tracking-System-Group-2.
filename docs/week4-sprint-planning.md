# Week 4 backend handoff

## Run locally

Run these commands from the project root.

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py runserver
```

SQLite is the local default. To use PostgreSQL, configure `backend/.env` from `backend/.env.example` and set `USE_SQLITE=False`. The sprint migration adds tables and does not rewrite existing issues. Start the React app from a second terminal.

```powershell
cd frontend
npm ci
npm run dev
```

Sign in with an existing Admin, Manager, or Project Lead account and select a project when creating a sprint. Other project members can view that project's plan. Sprints created in the old browser-only planner remain demo data. Live sprints are shared through the database, so create the real plan in the live app.

## Sprint and grouping API

Requests use the access token from `/api/v1/auth/login/` in the `Authorization: Bearer <token>` header. IDs in the following payloads are examples.

| Request | Body or filter |
| --- | --- |
| `GET /api/v1/sprints/` | Optional `?project=1`. Returns a paginated list and each row's `can_manage` flag. |
| `POST /api/v1/sprints/` | `{"project":1,"name":"Week 4","goal":"Close release blockers","start_date":"2026-12-21","end_date":"2026-12-28"}` |
| `GET/PATCH/DELETE /api/v1/sprints/12/` | Edit the name, goal, or dates. Delete a planned sprint to return its issues to the backlog. |
| `POST /api/v1/sprints/12/start/` | Empty body. Each project can have one active sprint. |
| `POST /api/v1/sprints/12/complete/` | `{"target_sprint":13}` moves unfinished issues into another planned sprint from the same project. Use `null` or omit the field to return them to the backlog. |
| `GET /api/v1/sprints/12/metrics/` | Returns issue counts, estimated issue count, total story points, velocity, and completion rate. |
| `POST /api/v1/sprints/epics/` | `{"project":1,"title":"Issue triage","description":"Organize incoming bugs"}` |
| `POST /api/v1/sprints/stories/` | `{"epic":4,"title":"Detect duplicate reports"}` |
| `PATCH /api/v1/sprints/issues/42/` | `{"sprint":12,"story":8,"story_points":5}`. One or more fields may be supplied. Set `sprint` to `null` to unschedule an issue. |
| `GET /api/v1/bugs/` | Add `?sprint=12`, `?sprint=backlog`, `?story=8`, or `?epic=4` to the existing issue filters. |
| `POST /api/v1/ai/analyze-draft/` | `{"project":1,"title":"API endpoint times out","module":"API"}`. Response includes `data.recommended_developer`, which can be null. |

Epic and story URLs support list and detail views plus updates and deletes. The project on a sprint or epic and the parent epic of a story are set at creation.

## How to demo

1. Create a sprint from **Sprint Planning**. Move a backlog ticket using its dropdown.
2. Start the sprint and open it in **Kanban Board**. Reload the page to show that the sprint and assignment persist.
3. Inspect the sprint metrics endpoint. Completion rate is closed issues divided by all assigned issues. Velocity is the sum of story points on closed issues. Unestimated issues still count toward completion.
4. Complete the sprint and show how unfinished work goes to the backlog or a later planned sprint. The completed sprint retains its pre-move metrics. A reopened issue can be scheduled again.
5. Select a project when reporting a bug and run **Analyze Draft**. The developer card reads the server's experience and workload score. The suggestion is applied when a user accepts it.

The module uses the existing Django issue workflow and team RBAC. Sprint and grouping writes are available to Admins, Managers, and the Project Lead. The issue's status still moves through the existing workflow, independent of its placement in a sprint.

## Verification

From `backend`, run `python manage.py check`, `python manage.py makemigrations --check --dry-run`, and `python -m pytest`. Run `npm run build` from `frontend`. The focused Week 4 tests live in `backend/apps/sprints/tests/test_week4.py`. Existing release readiness fixtures also follow the implemented Week 3 status transitions.

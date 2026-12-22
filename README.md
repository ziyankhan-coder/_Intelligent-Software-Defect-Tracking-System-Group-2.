# BugFlow — Software Issue Tracking & Resolution Platform

> Infosys 8-Week Software Group Project

A centralized Software Issue Tracking & Resolution Platform built with **Django + DRF** (backend), **PostgreSQL** (database), and **React.js** (frontend).

## 🚀 Quick Start (Backend)

```bash
cd backend
pip install -r requirements.txt
cp .env.example .env          # Configure your environment
python manage.py migrate
python manage.py runserver 8000
```
## 📡 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/v1/auth/register/` | Register new user |
| `POST` | `/api/v1/auth/login/` | Login → JWT tokens + user role |
| `POST` | `/api/v1/auth/token/refresh/` | Refresh expired token |
| `GET` | `/api/v1/auth/me/` | Get authenticated user profile |
| `GET` | `/api/v1/auth/users/` | List users (supports `?role=` and `?department=` filters) |
| `PATCH` | `/api/v1/auth/users/<id>/role/` | Update user role (Admin only) |
| `GET/POST` | `/api/v1/bugs/` | List/Create issues (with AI auto-classification hook, filters & search) |
| `GET/PATCH/DELETE` | `/api/v1/bugs/<id>/` | Issue detail/update/delete (RBAC + strict state machine enforced) |
| `POST/PATCH` | `/api/v1/bugs/<id>/transition/` | Transition issue status along strict workflow state machine |
| `POST/PATCH` | `/api/v1/bugs/<id>/assign/` | Assign issue to a validated project member |
| `POST/PATCH` | `/api/v1/bugs/<id>/reassign/` | Reassign issue to another project member |
| `POST/PATCH` | `/api/v1/bugs/<id>/escalate/` | Escalate issue priority/severity and notify project leads |
| `GET` | `/api/v1/bugs/summary/` | Dashboard counts (status, severity, priority, unassigned) |
| `GET/POST` | `/api/v1/projects/` | List/Create projects |
| `GET/POST` | `/api/v1/sprints/` | List or create project sprints |
| `POST` | `/api/v1/sprints/<id>/start/` or `complete/` | Start a sprint or complete it and move unfinished issues |
| `GET` | `/api/v1/sprints/<id>/metrics/` | Completion rate, issue totals, and story-point velocity |
| `GET/POST` | `/api/v1/sprints/epics/` and `/api/v1/sprints/stories/` | List and create project epics and stories |
| `PATCH` | `/api/v1/sprints/issues/<id>/` | Update an issue's sprint, story, or story points |
| `POST` | `/api/v1/ai/analyze-draft/` | AI triage category, severity, priority & developer suggestion |
| `GET` | `/api/v1/ai/duplicates/` | TF-IDF + Cosine Similarity duplicate bug search |

## 🔑 Authentication

Uses **SimpleJWT** (self-hosted, no external API key needed).

```bash
# Login
curl -X POST http://127.0.0.1:8000/api/v1/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"username": "ziyan", "password": "BugFlow@2026"}'

# Use the token
curl http://127.0.0.1:8000/api/v1/bugs/ \
  -H "Authorization: Bearer <access_token>"
```

## 👥 Team

| Member | Role | Modules |
|--------|------|---------|
| Ziyan | Backend Lead | Django setup, JWT auth, Issue models, RBAC |
| Ramya | Frontend Lead | React.js, Tailwind, Kanban board |
| Sreevarshinii | AI Logic Lead | NLP triage, duplicate detection |
| Naren | Integration & Test | Docker, CI/CD, pytest |
| Nandhini | Backend & QA | Collaboration, QA testing |

## 📋 Tech Stack

- **Backend:** Python 3, Django 5, Django REST Framework
- **Auth:** SimpleJWT (HMAC-SHA256)
- **Database:** PostgreSQL (SQLite for local dev)
- **Frontend:** React.js + Tailwind CSS (separate repo)
## Project Status
- [x] Project setup, modular Django apps, PostgreSQL schema
- [x] JWT authentication (login, register, token refresh)
- [x] Issue and project REST APIs (CRUD, filters, search, pagination, summary)
- [x] Role-based access control (RBAC) across Admin, Manager, Developer, QA & Viewer
- [x] Strict Workflow State Machine (`Open → Triaged → In Progress → Code Review → QA Testing → Closed`)
- [x] Issue Assignment, Reassignment, and Escalation endpoints + Collaboration/Audit/Notifications
- [x] AI triage draft analysis, TF-IDF duplicate detection, and issue creation auto-classification hook
- [x] Database-backed sprint planning, Kanban sprint filtering, epic/story grouping, sprint metrics, and developer suggestions
- [ ] Analytics dashboards (`analytics_app`) and final load/UAT optimization

[Week 4 sprint setup and API handoff](docs/week4-sprint-planning.md)

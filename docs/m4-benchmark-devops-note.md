# BugFlow Milestone 4 — Benchmark & DevOps Note

## Verification Summary
- **Backend Unit Tests:** 451 passed (`pytest --cov=apps --cov-report=term-missing`)
- **Total Code Coverage:** 95%
- **Load Testing (Locust):** 39.4 RPS, 0% failures (endpoint aligned to `/api/v1/bugs/`)
- **Reports:** Locust CSV & HTML reports generated locally

## Deployment Scaffold (PR #8)
- **Branch:** `feature/naren-m4-prod-docker` -> `main` (Review requested from `nandhiniraaj`)
- **Files:** `docker-compose.prod.yml`, `deploy/nginx/nginx.conf`, `deploy/nginx/Dockerfile`
- **Template Added:** `backend/.env.prod.example` (no real secrets committed)

## Pre-Production Checklist
- [ ] Replace placeholders in `backend/.env.prod` (`SECRET_KEY`, DB password, `ALLOWED_HOSTS`)
- [ ] Verify `docker compose -f docker-compose.prod.yml config` and container builds in CI/reviewer machine
- [ ] Run `python manage.py migrate` and `python manage.py collectstatic --noinput`
- [ ] Confirm live API & frontend healthcheck after deploy

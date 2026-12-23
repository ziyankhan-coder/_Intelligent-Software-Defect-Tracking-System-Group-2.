# BugFlow – AI Triage Module

## 1. Overview

The AI Triage module is a component of BugFlow, a Software Issue Tracking and Resolution Platform.

Its primary purpose is to automatically analyze bug reports and predict their categories and severity levels. This helps streamline bug classification, reduce manual effort, and support faster issue management.

The current implementation uses a rule-based approach with NLP text preprocessing.

## 2. Implemented Features

### 2.1 Automatic Bug Categorization

Automatically classifies bug reports into four categories:

- **UI:** User interface and visual-related issues.
- **API:** API, endpoint, server, and request-related issues.
- **DB:** Database, SQL, and data-related issues.
- **Auth:** Authentication, authorization, login, and permission-related issues.

### 2.2 Severity Prediction

Predicts the severity of reported bugs using predefined keyword rules.

Supported severity levels:

- **Critical:** Major system failures, data loss, database corruption, and complete outages.
- **High:** Login failures, payment failures, server errors, and authentication failures.
- **Medium:** Validation errors, incorrect responses, and general functionality issues.
- **Low:** Minor visual defects, spelling mistakes, and cosmetic issues.

### 2.3 NLP Text Preprocessing

The module uses NLTK for basic text preprocessing, including:

- Lowercase conversion.
- Tokenization.
- Stopword removal.
- Lemmatization.
- Preservation of negation words such as "not" and "no".

## 3. Technology Stack

| Technology | Purpose |
|---|---|
| Python | Core implementation |
| Django | Backend framework |
| Django REST Framework | API development |
| NLTK | NLP preprocessing |
| PostgreSQL | Project database |
| Postman | API testing |

## 4. Module Structure

```text
ai_triage/
│
├── __init__.py
├── apps.py
├── models.py
├── rules.py
├── utils.py
├── services.py
├── serializers.py
├── views.py
├── urls.py
├── tests.py
├── README.md
│
└── data/
    └── bugflow_sample_bug_dataset_200.csv
```

### File Responsibilities

| File | Description |
|---|---|
| `apps.py` | Django application configuration. |
| `models.py` | Database models for the module. |
| `rules.py` | Predefined category and severity keyword rules. |
| `utils.py` | NLP text preprocessing functions. |
| `services.py` | Core bug analysis and prediction logic. |
| `serializers.py` | Validates incoming API request data. |
| `views.py` | Handles API requests and returns predictions. |
| `urls.py` | Defines AI triage API routes. |
| `tests.py` | Test cases for the module. |
| `data/` | Contains the sample bug dataset. |

## 5. API Documentation

### Analyze Bug Draft

**Endpoint:**

`POST /api/v1/ai/analyze-draft/`

**Description:**

Accepts a bug title and description, analyzes the provided text, and returns the predicted category and severity.

**Request Body:**

```json
{
    "title": "Database crash",
    "description": "Database corruption caused complete system outage."
}
```

**Expected Response:**

```json
{
    "success": true,
    "message": "Bug analysis completed",
    "data": {
        "category": "DB",
        "severity": "Critical"
    }
}
```

### Response Status Codes

| Status Code | Description |
|---|---|
| 200 | Bug analysis completed successfully. |
| 400 | Invalid or missing request data. |
| 401 | Authentication credentials are missing or invalid. |
| 500 | Internal server error. |

**Authentication:** The endpoint currently requires an authenticated user.

## 6. Prediction Workflow

The current bug analysis workflow follows these steps:

1. Receive the bug title and description through the API.
2. Validate the incoming request using the serializer.
3. Combine the title and description.
4. Preprocess the text using NLP techniques.
5. Compare the processed text against predefined category keywords.
6. Predict severity using the severity keyword rules.
7. Return the predicted category and severity as a JSON response.

## 7. Dataset

A synthetic sample dataset containing 200 bug reports has been prepared for initial development and testing.

The dataset includes:

- UI-related bugs.
- API-related bugs.
- Database-related bugs.
- Authentication-related bugs.

Each record contains a bug ID, title, description, category, and severity.

The dataset is intended for development, validation, and future enhancements.

## 8. Setup Instructions

Install the required dependencies from the backend directory:

```bash
pip install -r requirements.txt
```

Download the required NLTK resources:

```bash
python -m nltk.downloader stopwords wordnet omw-1.4
```

Start the Django development server:

```bash
python manage.py runserver
```

The API can then be tested using Postman.

## 9. Testing

The API has been tested using Postman with sample bug reports covering the supported categories.

| Test Scenario | Predicted Category | Predicted Severity |
|---|---|---|
| Database crash | DB | Critical |
| Login issue | Auth | High |
| UI issue | UI | Low |
| Payment API failure | API | High |

All four test scenarios returned successful API responses with the expected predictions.

## 10. Current Limitations

- Predictions currently rely on predefined keyword-based rules.
- The system does not yet use a trained machine learning classification model.
- Prediction accuracy depends on the keywords and rules defined in the module.
- More extensive testing is required to handle ambiguous and complex bug descriptions.

## 11. Current Limitations and Future Enhancements

- Classification and severity predictions still rely on predefined keyword rules.
- Release velocity is estimated from recent resolved issues because the backend
  does not currently have a Sprint model.
- Reopened issues are only a proxy for escaped-defect risk; the data model does
  not record the stage where a defect was discovered.
- Improved NLP-based classification and prediction accuracy remain future work.

## 12. Duplicate Detection and Smart Assignment (Milestone 2)

The module now provides TF-IDF cosine-similarity duplicate detection. Candidate
issues are restricted to the selected project and exclude closed or merged issues.
The default duplicate threshold is 70%, and the API returns the top three matches.

`GET /api/v1/ai/duplicates/?project=<id>&title=<title>&description=<description>`

The developer recommendation ranks project members with the developer role using:

- `10 points` for each bug resolved in the requested module.
- `-3 points` for each currently active assigned issue.

The priority matrix combines:

- Severity: 40 Critical, 30 High, 20 Medium, 10 Low/5 Trivial.
- Business impact: 30 Critical, 20 High, 10 Medium, 0 Low.
- Module criticality: 30 Critical, 20 High, 10 Medium, 0 Low.

The resulting priority thresholds are:

- `Urgent`: score >= 75
- `High`: 55-74
- `Medium`: 35-54
- `Low`: below 35

TF-IDF vectors are cached for eight hours. Issue create/update/delete signals
advance the project cache generation so project data changes invalidate the cached
corpus. Development uses the Django local-memory cache; configure `REDIS_URL` to
share the cache across web and worker processes.

## 13. Milestone 3: Release Risk and AI Feedback

### Release readiness

`GET /api/v1/ai/release-readiness/?project=<id>`

The endpoint is limited to project members and Admins/Managers. This backend has
no Release model, so all non-duplicate project issues define the scope.

The readiness score combines:

- 60% issue completion percentage.
- 40% critical-backlog component, reduced by 20 points per unresolved critical
  issue (maximum reduction: 60 points).
- A velocity bonus of 5 points per issue/week resolved over the last 28 days
  (maximum: 20 points).

Risk levels are LOW (80-100), MEDIUM (60-79.99), HIGH (40-59.99), and CRITICAL
(below 40). There is no Sprint model in the current backend, so velocity is a
project/release-scoped 28-day resolution average, not a sprint-specific metric.

### Weekly quality insights

`GET /api/v1/ai/quality-insights/?project=<id>`

Returns week-over-week new issue counts by module and natural-language summaries
for increases. The Issue model does not record where a defect was discovered
(such as production or QA), so reopened issues in the last 30 days are included
only as an escaped-defect risk proxy, not a true defect-leakage rate.

### Duplicate detection and feedback

`GET /api/v1/ai/duplicates/?project=<id>&title=<text>&description=<text>`

Returns up to three project-scoped, open, non-duplicate issues above the configured
TF-IDF cosine-similarity threshold. The default is 0.70 and can be changed with
`AI_DUPLICATE_THRESHOLD` (valid range: 0 to 1). Issue create/update/delete signals
invalidate the project's cached index; a scheduled task also rebuilds indexes.

### Triage recommendation acceptance

`POST /api/v1/ai/recommendation-feedback/`

```json
{
  "project": 1,
  "issue": 12,
  "recommendation_type": "PRIORITY",
  "suggested_value": "HIGH",
  "selected_value": "HIGH",
  "accepted": true
}
```

Valid recommendation types are `PRIORITY`, `ASSIGNEE`, `CATEGORY`, and `DUPLICATE`.
The authenticated user and timestamp are stored with each decision.

`GET /api/v1/ai/recommendation-feedback/?project=<id>&type=<optional-type>`

Returns accepted/rejected totals and acceptance rates. Duplicate-decision metrics
provide evidence for reviewing the configured similarity threshold; threshold
changes remain explicit configuration rather than being silently auto-adjusted.

### Scheduled index refresh

`apps.ai_triage.reindex_project_tfidf_indexes` is scheduled every six hours by
Celery Beat. Local development defaults to Django's process-local cache. Set
`REDIS_URL` and `CELERY_BROKER_URL` to enable shared Redis cache and task dispatch.
The eight-hour index cache lifetime lets scheduled refreshes remain available between
runs. For multiple web/worker processes, Redis must be configured so they share that
cache; local-memory cache is process-specific.
Start the worker and scheduler from the `backend` directory:

```bash
celery -A bugflow worker --loglevel=INFO
celery -A bugflow beat --loglevel=INFO
```

The service tests cover release scoring, module trends, duplicate matching,
project-level API access, and acceptance metrics.

## 14. Week 7-8 Benchmark and Demo Preparation

### 50,000+ issue benchmark

Use the existing `seed_50k_bugs` command to create load-test issues, then run the
AI benchmark against a project that contains those issues:

```bash
python manage.py seed_50k_bugs
python manage.py benchmark_ai_triage --project <project-id> --iterations 10
```

The command reports:

- Candidate and indexed issue counts.
- Initial TF-IDF build time.
- Average cached duplicate-search time.
- Cached search p95.
- Whether cached p95 is within 300 ms.

The benchmark is an environment-dependent measurement. The 300 ms target is a
practical API target, not a guaranteed guarantee across every machine or database.

### Five live-demo scenarios

1. **Paraphrased duplicate:** submit a database crash in different wording and
   show the existing issue returned above the 70% threshold.
2. **Unrelated issue:** submit a UI alignment issue and show no duplicate match.
3. **Smart assignment:** submit a database issue and show the developer ranked
   by resolved module history and active workload.
4. **Priority matrix:** submit a critical issue with critical business impact and
   module criticality to show the urgent priority score.
5. **Release readiness:** show project completion, open critical bugs, recent
   resolution velocity, risk level, and module quality insight.

Run `python manage.py seed_data` before the demo to load deterministic users,
projects, closed issue history, and project membership data.

## 12. Duplicate Detection and Smart Assignment (Milestone 2)

The module now provides TF-IDF cosine-similarity duplicate detection. Candidate
issues are restricted to the selected project and exclude closed or merged issues.
The default duplicate threshold is 70%, and the API returns the top three matches.

`GET /api/v1/ai/duplicates/?project=<id>&title=<title>&description=<description>`

The developer recommendation ranks project members with the developer role using:

- `10 points` for each bug resolved in the requested module.
- `-3 points` for each currently active assigned issue.

The priority matrix combines:

- Severity: 40 Critical, 30 High, 20 Medium, 10 Low/5 Trivial.
- Business impact: 30 Critical, 20 High, 10 Medium, 0 Low.
- Module criticality: 30 Critical, 20 High, 10 Medium, 0 Low.

The resulting priority thresholds are:

- `Urgent`: score >= 75
- `High`: 55-74
- `Medium`: 35-54
- `Low`: below 35

TF-IDF vectors are cached in Django's configured cache backend for five minutes.
Issue create/update/delete signals advance the project cache generation so project
data changes invalidate the cached corpus. Development uses the Django local-memory
cache by default and can use Redis by configuring `DJANGO_CACHE_BACKEND`.

---

**Module:** AI Triage & Smart Resolution  
**Project:** BugFlow – Software Issue Tracking & Resolution Platform
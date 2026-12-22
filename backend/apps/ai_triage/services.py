from django.core.cache import cache
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .rules import CATEGORY_RULES, SEVERITY_RULES
from .utils import preprocess_text


DUPLICATE_THRESHOLD = 0.70
DUPLICATE_LIMIT = 3
VECTOR_CACHE_TIMEOUT = 300

ACTIVE_ISSUE_STATUSES = (
    "OPEN",
    "TRIAGED",
    "IN_PROGRESS",
    "CODE_REVIEW",
    "QA_TESTING",
)

SEVERITY_PRIORITY_WEIGHTS = {
    "CRITICAL": 40,
    "HIGH": 30,
    "MEDIUM": 20,
    "LOW": 10,
    "TRIVIAL": 5,
}

BUSINESS_IMPACT_WEIGHTS = {
    "critical": 30,
    "high": 20,
    "medium": 10,
    "low": 0,
}

MODULE_CRITICALITY_WEIGHTS = {
    "critical": 30,
    "high": 20,
    "medium": 10,
    "low": 0,
}


def invalidate_project_ai_cache(project_id):
    """Bump the project-specific cache generation after issue data changes."""
    if project_id:
        version_key = f"ai_triage:tfidf:version:{project_id}"
        current = cache.get(version_key, 0)
        cache.set(version_key, int(current) + 1, timeout=None)


def predict_category(title, description):

    # Combine title and description
    raw_text = f"{title} {description}"

    # Preprocess bug report
    cleaned_text = preprocess_text(raw_text)

    # Check category keywords
    category_scores = {}

    for category, keywords in CATEGORY_RULES.items():

        score = 0

        for keyword in keywords:

            cleaned_keyword = preprocess_text(keyword)

            if cleaned_keyword in cleaned_text:
                score += 1

        category_scores[category] = score

    # Find category with highest score
    best_category = max(category_scores, key=category_scores.get)

    # Return Unknown if no keywords match
    if category_scores[best_category] == 0:
        return "Unknown"

    return best_category


def predict_severity(title, description):

    # Combine title and description
    raw_text = f"{title} {description}"

    # Preprocess bug report
    cleaned_text = preprocess_text(raw_text)

    # Check severity from highest to lowest
    severity_order = [
        "Critical",
        "High",
        "Medium",
        "Low"
    ]

    for severity in severity_order:

        for keyword in SEVERITY_RULES[severity]:

            cleaned_keyword = preprocess_text(keyword)

            if cleaned_keyword in cleaned_text:
                return severity

    # Default severity
    return "Medium"


def analyze_bug(title, description):

    category = predict_category(title, description)

    severity = predict_severity(title, description)

    return {
        "category": category,
        "severity": severity
    }


def _safe_text(title=None, description=None, reproduction_steps=None, module_name=None):
    values = (
        title if isinstance(title, str) else "",
        description if isinstance(description, str) else "",
        reproduction_steps if isinstance(reproduction_steps, str) else "",
        module_name if isinstance(module_name, str) else "",
    )
    return preprocess_text(" ".join(value for value in values if value.strip()))


def _get_vector_cache(project_id):
    from apps.issues.models import Issue

    candidates = list(
        Issue.objects.filter(
            project_id=project_id,
            is_duplicate=False,
        ).exclude(status="CLOSED").only(
            "id",
            "title",
            "description",
            "reproduction_steps",
            "module",
            "updated_at",
        ).order_by("-updated_at")
    )

    if not candidates:
        return None

    corpus_signature = "|".join(
        str((issue.id, issue.updated_at.isoformat()))
        for issue in candidates
    )
    version = cache.get(f"ai_triage:tfidf:version:{project_id}", 0)
    key = (
        f"ai_triage:tfidf:v1:{project_id}:{version}:"
        f"{len(candidates)}:{abs(hash(corpus_signature))}"
    )

    cached = cache.get(key)
    if cached:
        return cached

    texts = [
        _safe_text(
            issue.title,
            issue.description,
            issue.reproduction_steps,
            issue.module,
        )
        for issue in candidates
    ]
    if not texts or all(not text for text in texts):
        return None

    vectorizer = TfidfVectorizer(
        lowercase=True,
        ngram_range=(1, 2),
        min_df=1,
        sublinear_tf=True,
    )
    matrix = vectorizer.fit_transform(texts)
    cached = {
        "vectorizer": vectorizer,
        "matrix": matrix,
        "issue_ids": [issue.id for issue in candidates],
        "issues": {issue.id: issue for issue in candidates},
    }
    cache.set(key, cached, timeout=VECTOR_CACHE_TIMEOUT)
    return cached


def find_duplicate_bugs(
    title,
    description="",
    project_id=None,
    reproduction_steps="",
    module_name="",
    threshold=DUPLICATE_THRESHOLD,
    limit=DUPLICATE_LIMIT,
):
    """Return project-scoped open bugs with cosine similarity above the threshold."""
    if not project_id:
        return []

    draft_text = _safe_text(title, description, reproduction_steps, module_name)
    if not draft_text:
        return []

    cached = _get_vector_cache(project_id)
    if not cached:
        return []

    draft_vector = cached["vectorizer"].transform([draft_text])
    scores = cosine_similarity(draft_vector, cached["matrix"]).flatten()
    ranked = sorted(
        zip(cached["issue_ids"], scores),
        key=lambda item: item[1],
        reverse=True,
    )

    matches = []
    for issue_id, score in ranked:
        if len(matches) >= limit:
            break
        if float(score) < threshold:
            continue

        issue = cached["issues"][issue_id]
        matches.append({
            "issue_id": issue.id,
            "title": issue.title,
            "module": issue.module,
            "status": issue.status,
            "similarity": round(float(score), 4),
            "similarity_percent": round(float(score) * 100, 2),
        })
    return matches


def recommend_developer(project_id, module_name="", limit=3):
    """Rank project developers by module experience and active workload."""
    if not project_id:
        return []

    from apps.collab.models import ProjectMembership, ProjectMembershipRole
    from apps.issues.models import Issue
    from apps.users.models import UserRole

    memberships = ProjectMembership.objects.filter(
        project_id=project_id,
        role__in=[
            ProjectMembershipRole.DEVELOPER,
            ProjectMembershipRole.LEAD,
        ],
        user__role=UserRole.DEVELOPER,
        user__is_active=True,
    ).select_related("user")

    module_name = (module_name or "").strip()
    recommendations = []

    for membership in memberships:
        developer = membership.user
        resolved_query = Issue.objects.filter(
            project_id=project_id,
            assignee=developer,
            status="CLOSED",
        )
        if module_name:
            resolved_query = resolved_query.filter(module__iexact=module_name)
        resolved_count = resolved_query.count()

        active_count = Issue.objects.filter(
            project_id=project_id,
            assignee=developer,
            status__in=ACTIVE_ISSUE_STATUSES,
        ).count()

        score = (resolved_count * 10) - (active_count * 3)
        recommendations.append({
            "developer_id": developer.id,
            "username": developer.username,
            "score": score,
            "resolved_in_module": resolved_count,
            "active_workload": active_count,
            "reason": (
                f"{resolved_count} resolved bug(s) in {module_name or 'this project'} "
                f"with {active_count} active assignment(s)"
            ),
        })

    recommendations.sort(
        key=lambda item: (
            item["score"],
            item["resolved_in_module"],
            -item["active_workload"],
            item["username"].lower(),
        ),
        reverse=True,
    )
    return recommendations[:limit]


def calculate_priority(
    severity,
    business_impact="medium",
    module_criticality="medium",
):
    """Calculate a transparent priority score from severity and configurable factors."""
    severity_key = (severity or "MEDIUM").upper()
    if severity_key == "CRITICAL":
        severity_key = "CRITICAL"
    elif severity_key == "HIGH":
        severity_key = "HIGH"
    elif severity_key in ("LOW", "TRIVIAL"):
        severity_key = "LOW" if severity_key == "LOW" else "TRIVIAL"
    else:
        severity_key = "MEDIUM"

    impact_key = str(business_impact or "medium").lower()
    module_key = str(module_criticality or "medium").lower()

    score = (
        SEVERITY_PRIORITY_WEIGHTS.get(severity_key, 20)
        + BUSINESS_IMPACT_WEIGHTS.get(impact_key, 10)
        + MODULE_CRITICALITY_WEIGHTS.get(module_key, 10)
    )

    if score >= 75:
        priority = "URGENT"
    elif score >= 55:
        priority = "HIGH"
    elif score >= 35:
        priority = "MEDIUM"
    else:
        priority = "LOW"

    return {
        "priority": priority,
        "score": score,
        "breakdown": {
            "severity": SEVERITY_PRIORITY_WEIGHTS.get(severity_key, 20),
            "business_impact": BUSINESS_IMPACT_WEIGHTS.get(impact_key, 10),
            "module_criticality": MODULE_CRITICALITY_WEIGHTS.get(module_key, 10),
        },
    }


def triage_issue(
    title,
    description="",
    project_id=None,
    module_name="",
    reproduction_steps="",
    business_impact="medium",
    module_criticality="medium",
):
    """Return the structured AI triage payload used by issue creation and triage APIs."""
    category = predict_category(title or "", description or "")
    severity = predict_severity(title or "", description or "")
    priority = calculate_priority(
        severity,
        business_impact=business_impact,
        module_criticality=module_criticality,
    )
    recommendations = (
        recommend_developer(
            project_id, module_name=module_name or (category if category != 'Unknown' else ''), limit=1,
        )
        if project_id
        else []
    )
    return {
        "category": category,
        "severity": severity.upper() if severity else "MEDIUM",
        "priority": priority,
        "duplicates": find_duplicate_bugs(
            title=title,
            description=description,
            project_id=project_id,
            reproduction_steps=reproduction_steps,
            module_name=module_name,
        ),
        "recommended_developer": recommendations[0] if recommendations else None,
    }

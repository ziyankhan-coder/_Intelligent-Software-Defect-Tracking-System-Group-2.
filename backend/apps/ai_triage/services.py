import os
import re

from django.core.cache import cache
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .rules import CATEGORY_RULES, SEVERITY_RULES
from .utils import preprocess_text


DUPLICATE_THRESHOLD = float(os.getenv("AI_DUPLICATE_THRESHOLD", "0.70"))
DUPLICATE_LIMIT = 3
DUPLICATE_CACHE_TIMEOUT = 8 * 60 * 60

if not 0 <= DUPLICATE_THRESHOLD <= 1:
    raise ValueError("AI_DUPLICATE_THRESHOLD must be between 0 and 1.")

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


def _duplicate_cache_key(project_id):
    generation = cache.get(f"ai_triage:duplicate_generation:{project_id}", 0)
    return f"ai_triage:duplicates:v1:{project_id}:{generation}"


def invalidate_project_ai_cache(project_id):
    """Advance the project's index generation after issue data changes."""
    if project_id:
        key = f"ai_triage:duplicate_generation:{project_id}"
        cache.set(key, int(cache.get(key, 0)) + 1, timeout=None)


def _issue_document(issue):
    text = " ".join(
        value
        for value in (
            issue.title,
            issue.description,
            issue.reproduction_steps,
            issue.module,
        )
        if value
    )
    return re.sub(r"\s+", " ", text.lower()).strip()


def rebuild_project_tfidf_index(project_id):
    """Build and cache the open, non-duplicate issue corpus for one project."""
    from apps.issues.models import Issue

    candidates = list(
        Issue.objects.filter(project_id=project_id, is_duplicate=False)
        .exclude(status="CLOSED")
        .only("id", "title", "description", "reproduction_steps", "module", "status")
        .order_by("id")
    )
    documents = [
        (issue, _issue_document(issue))
        for issue in candidates
    ]
    documents = [
        (issue, text)
        for issue, text in documents
        if re.search(r"(?u)\b\w+\b", text)
    ]

    key = _duplicate_cache_key(project_id)
    if not documents:
        cache.set(
            key,
            {"vectorizer": None, "matrix": None, "issues": []},
            timeout=DUPLICATE_CACHE_TIMEOUT,
        )
        return {"project_id": project_id, "indexed_issues": 0}

    vectorizer = TfidfVectorizer(
        lowercase=True,
        analyzer="char_wb",
        ngram_range=(2, 4),
        sublinear_tf=True,
    )
    matrix = vectorizer.fit_transform([text for _, text in documents])
    index = {
        "vectorizer": vectorizer,
        "matrix": matrix,
        "issues": [issue for issue, _ in documents],
    }
    cache.set(key, index, timeout=DUPLICATE_CACHE_TIMEOUT)
    return {"project_id": project_id, "indexed_issues": len(documents)}


def find_duplicate_bugs(
    title,
    description="",
    project_id=None,
    reproduction_steps="",
    module_name="",
    threshold=DUPLICATE_THRESHOLD,
    limit=DUPLICATE_LIMIT,
):
    """Return project-scoped open bug matches above a cosine-similarity threshold."""
    if not project_id:
        return []

    draft = re.sub(
        r"\s+",
        " ",
        " ".join(
            value
            for value in (title, description, reproduction_steps, module_name)
            if isinstance(value, str) and value
        ).lower(),
    ).strip()
    if not re.search(r"(?u)\b\w+\b", draft):
        return []

    key = _duplicate_cache_key(project_id)
    index = cache.get(key)
    if index is None:
        rebuild_project_tfidf_index(project_id)
        index = cache.get(key)
    if not index or not index["issues"]:
        return []

    scores = cosine_similarity(
        index["vectorizer"].transform([draft]),
        index["matrix"],
    ).flatten()
    ranked = sorted(
        zip(index["issues"], scores),
        key=lambda item: (-float(item[1]), item[0].id),
    )
    return [
        {
            "issue_id": issue.id,
            "title": issue.title,
            "module": issue.module,
            "status": issue.status,
            "similarity": round(float(score), 4),
            "similarity_percent": round(float(score) * 100, 2),
        }
        for issue, score in ranked
        if float(score) >= threshold
    ][:max(0, limit)]


def predict_category(title, description):
    raw_text = f"{title} {description}"
    cleaned_text = preprocess_text(raw_text)
    category_scores = {}

    for category, keywords in CATEGORY_RULES.items():
        score = 0
        for keyword in keywords:
            cleaned_keyword = preprocess_text(keyword)
            if cleaned_keyword in cleaned_text:
                score += 1
        category_scores[category] = score

    best_category = max(category_scores, key=category_scores.get)
    if category_scores[best_category] == 0:
        return "Unknown"
    return best_category


def predict_severity(title, description):
    raw_text = f"{title} {description}"
    cleaned_text = preprocess_text(raw_text)
    severity_order = ["Critical", "High", "Medium", "Low"]

    for severity in severity_order:
        for keyword in SEVERITY_RULES[severity]:
            cleaned_keyword = preprocess_text(keyword)
            if cleaned_keyword in cleaned_text:
                return severity
    return "Medium"


def analyze_bug(title, description):
    return {
        "category": predict_category(title, description),
        "severity": predict_severity(title, description),
    }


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
    """Calculate priority using severity, business impact, and module criticality."""
    severity_key = (severity or "MEDIUM").upper()
    if severity_key not in SEVERITY_PRIORITY_WEIGHTS:
        severity_key = "MEDIUM"

    impact_key = str(business_impact or "medium").lower()
    module_key = str(module_criticality or "medium").lower()
    score = (
        SEVERITY_PRIORITY_WEIGHTS[severity_key]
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
            "severity": SEVERITY_PRIORITY_WEIGHTS[severity_key],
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
    """Return classification, priority, duplicate matches, and developer recommendation."""
    category = predict_category(title or "", description or "")
    severity = predict_severity(title or "", description or "")
    priority = calculate_priority(
        severity,
        business_impact=business_impact,
        module_criticality=module_criticality,
    )
    recommendations = (
        recommend_developer(project_id, module_name=module_name, limit=1)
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


def record_recommendation_feedback(
    project,
    issue,
    user,
    recommendation_type,
    suggested_value,
    selected_value,
    accepted,
):
    from .models import AIRecommendationFeedback

    return AIRecommendationFeedback.objects.create(
        project=project,
        issue=issue,
        user=user,
        recommendation_type=recommendation_type,
        suggested_value=suggested_value,
        selected_value=selected_value,
        accepted=accepted,
    )


def get_recommendation_feedback_metrics(project_id, recommendation_type=None):
    from django.db.models import Count, Q
    from .models import AIRecommendationFeedback

    feedback = AIRecommendationFeedback.objects.filter(project_id=project_id)
    if recommendation_type:
        feedback = feedback.filter(recommendation_type=recommendation_type)

    grouped = feedback.values("recommendation_type").annotate(
        total=Count("id"),
        accepted=Count("id", filter=Q(accepted=True)),
    )
    by_type = {
        row["recommendation_type"]: {
            "total": row["total"],
            "accepted": row["accepted"],
            "rejected": row["total"] - row["accepted"],
            "acceptance_rate_percent": round(
                row["accepted"] / row["total"] * 100, 2
            ) if row["total"] else 0,
        }
        for row in grouped
    }
    total = sum(row["total"] for row in by_type.values())
    accepted = sum(row["accepted"] for row in by_type.values())
    return {
        "project_id": project_id,
        "total": total,
        "accepted": accepted,
        "rejected": total - accepted,
        "acceptance_rate_percent": round(accepted / total * 100, 2) if total else 0,
        "by_type": by_type,
    }

from datetime import timedelta

from django.db.models import Count
from django.utils import timezone

from apps.issues.models import Issue, IssueSeverity, IssueStatus


def calculate_release_readiness(project_id, now=None):
    """Estimate project readiness from completion, critical backlog, and recent velocity."""
    now = now or timezone.now()
    scope = Issue.objects.filter(project_id=project_id, is_duplicate=False)

    total_issues = scope.count()
    resolved_issues = scope.filter(status=IssueStatus.CLOSED).count()
    open_critical = scope.filter(
        severity=IssueSeverity.CRITICAL,
    ).exclude(status=IssueStatus.CLOSED).count()

    recent_resolved = scope.filter(
        status=IssueStatus.CLOSED,
        resolved_at__gte=now - timedelta(days=28),
        resolved_at__lte=now,
    ).count()
    weekly_velocity = round(recent_resolved / 4, 2)
    completion_percentage = (
        round(resolved_issues / total_issues * 100, 2) if total_issues else 100.0
    )
    critical_backlog_component = max(0, 100 - min(60, open_critical * 20))
    velocity_bonus = min(20, round(weekly_velocity * 5))
    score = round(
        min(
            100,
            max(
                0,
                completion_percentage * 0.6
                + critical_backlog_component * 0.4
                + velocity_bonus,
            ),
        ),
        2,
    )

    if score >= 80:
        risk_level = "LOW"
    elif score >= 60:
        risk_level = "MEDIUM"
    elif score >= 40:
        risk_level = "HIGH"
    else:
        risk_level = "CRITICAL"

    return {
        "project_id": project_id,
        "score": score,
        "risk_level": risk_level,
        "total_issues": total_issues,
        "resolved_issues": resolved_issues,
        "completion_percentage": completion_percentage,
        "open_critical_bugs": open_critical,
        "resolved_last_28_days": recent_resolved,
        "estimated_weekly_velocity": weekly_velocity,
        "estimated_critical_clearance_weeks": (
            round(open_critical / weekly_velocity, 2) if weekly_velocity else None
        ),
        "formula": (
            "60% completion + 40% critical-backlog component "
            "(100 - 20 per open critical, capped at 60 penalty) + "
            "5 points per issue/week resolved over the last 28 days, capped at 20"
        ),
        "velocity_note": (
            "No Sprint model exists in this checkout; weekly velocity is estimated "
            "from issues resolved in the last 28 days."
        ),
    }


def build_quality_insights(project_id, now=None):
    """Summarize week-over-week module defect trends and reopened-issue proxy counts."""
    now = now or timezone.now()
    current_start = now - timedelta(days=7)
    previous_start = now - timedelta(days=14)
    issues = Issue.objects.filter(project_id=project_id, is_duplicate=False)

    current_counts = {
        row["module"] or "Unspecified": row["count"]
        for row in issues.filter(created_at__gte=current_start, created_at__lte=now)
        .values("module")
        .annotate(count=Count("id"))
    }
    previous_counts = {
        row["module"] or "Unspecified": row["count"]
        for row in issues.filter(created_at__gte=previous_start, created_at__lt=current_start)
        .values("module")
        .annotate(count=Count("id"))
    }

    modules = sorted(set(current_counts) | set(previous_counts))
    trends = []
    insights = []
    for module in modules:
        current = current_counts.get(module, 0)
        previous = previous_counts.get(module, 0)
        change = (
            round((current - previous) / previous * 100, 2)
            if previous
            else (100.0 if current else 0.0)
        )
        trends.append({
            "module": module,
            "current_week": current,
            "previous_week": previous,
            "change_percent": change,
        })
        if current > previous and current > 0:
            if previous:
                insights.append(
                    f"{module} saw {current} new defect(s) this week, "
                    f"up {change:g}% from the previous week."
                )
            else:
                insights.append(
                    f"{module} saw {current} new defect(s) this week; "
                    "there were none in the previous week."
                )

    reopened_count = issues.filter(
        status=IssueStatus.REOPENED,
        updated_at__gte=now - timedelta(days=30),
        updated_at__lte=now,
    ).count()
    if reopened_count:
        insights.append(
            f"{reopened_count} issue(s) were reopened in the last 30 days; "
            "this is a proxy for escaped-defect risk."
        )
    if not insights:
        insights.append("No week-over-week module defect spike was detected.")

    return {
        "project_id": project_id,
        "period_days": 7,
        "module_trends": trends,
        "reopened_issues_last_30_days": reopened_count,
        "insights": insights,
        "leakage_note": (
            "The issue model has no production-discovery or test-stage field; "
            "reopened issues are reported only as an escaped-defect proxy."
        ),
    }

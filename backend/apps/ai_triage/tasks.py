from celery import shared_task

from apps.issues.models import Issue
from .services import rebuild_project_tfidf_index


@shared_task(name="apps.ai_triage.reindex_project_tfidf_indexes")
def reindex_project_tfidf_indexes():
    project_ids = (
        Issue.objects.order_by()
        .values_list("project_id", flat=True)
        .distinct()
    )
    results = [
        rebuild_project_tfidf_index(project_id)
        for project_id in project_ids
    ]
    return {
        "projects_indexed": len(results),
        "issues_indexed": sum(result["indexed_issues"] for result in results),
    }

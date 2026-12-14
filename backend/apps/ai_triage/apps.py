from django.apps import AppConfig


class AiTriageConfig(AppConfig):
    default_auto_field = "django.db.models.BigAutoField"
    name = "apps.ai_triage"
    verbose_name = "AI Triage & Smart Resolution"

    def ready(self):
        from django.db.models.signals import post_delete, post_save

        from apps.issues.models import Issue
        from .services import invalidate_project_ai_cache

        def invalidate_issue_cache(sender, instance, **kwargs):
            invalidate_project_ai_cache(instance.project_id)

        post_save.connect(
            invalidate_issue_cache,
            sender=Issue,
            dispatch_uid="ai_triage.invalidate_issue_cache.save",
        )
        post_delete.connect(
            invalidate_issue_cache,
            sender=Issue,
            dispatch_uid="ai_triage.invalidate_issue_cache.delete",
        )

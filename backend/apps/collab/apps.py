from django.apps import AppConfig

class CollabConfig(AppConfig):
    default_auto_field = 'django.db.models.BigAutoField'
    name = 'apps.collab'
    verbose_name = 'Collaboration & Projects'

    def ready(self):
        # Register audit-trail / notification signal handlers
        from . import signals  # noqa: F401

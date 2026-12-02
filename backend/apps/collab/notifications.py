"""
Single entry point for creating in-app notifications.

Naren's Week 4 task moves notification delivery to Celery: wrap `notify_users` in a
task (or call it from one) - nothing else needs to change.
"""

from .models import Notification


def notify_users(recipients, message, notification_type, issue=None, actor=None):
    """
    Create one notification per distinct recipient. The person who caused the event
    (`actor`) is never notified about their own action, and missing users are ignored.
    Returns the number of notifications created.
    """
    seen = set()
    rows = []
    for user in recipients:
        if user is None or user.pk in seen:
            continue
        seen.add(user.pk)
        if actor is not None and user.pk == actor.pk:
            continue
        rows.append(Notification(
            recipient=user, actor=actor, issue=issue,
            notification_type=notification_type, message=message[:300],
        ))
    if rows:
        Notification.objects.bulk_create(rows)
    return len(rows)

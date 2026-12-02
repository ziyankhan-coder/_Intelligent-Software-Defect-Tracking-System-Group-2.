"""
Automatic audit trail + notifications for issues (Week 3-4, Nandhini).

pre_save  remembers the values currently in the database
post_save compares them with the new values and writes one AuditLog row per changed
          field (actor, field, old value, new value), then notifies the people involved.

Limitation: QuerySet.update() and bulk_update() do not fire signals, so changes made
that way are not logged. Always use .save() for changes that must be audited.
"""

from django.contrib.auth import get_user_model
from django.db.models.signals import post_save, pre_save
from django.dispatch import receiver

from apps.issues.models import Issue
from .audit_context import get_current_actor
from .models import AuditAction, AuditLog, NotificationType
from .notifications import notify_users

TRACKED_FIELDS = (
    'title', 'description', 'reproduction_steps', 'issue_type', 'severity', 'priority',
    'status', 'module', 'tags', 'environment', 'assignee_id', 'is_duplicate',
    'duplicate_of_id', 'resolved_at',
)

# Shown to people as these names rather than raw column names
FIELD_LABELS = {'assignee_id': 'assignee', 'duplicate_of_id': 'duplicate_of'}


def _snapshot(issue):
    return {field: getattr(issue, field) for field in TRACKED_FIELDS}


def _ticket_ref(issue):
    return f"{issue.project.key}-{issue.pk}"


def _display(field, value):
    """Human-readable text for a stored value."""
    if value is None or value == '':
        return ''
    if field == 'assignee_id':
        user = get_user_model().objects.filter(pk=value).only('username').first()
        return user.username if user else f"user #{value}"
    if field == 'duplicate_of_id':
        return f"#{value}"
    return str(value)


@receiver(pre_save, sender=Issue)
def remember_old_values(sender, instance, raw=False, **kwargs):
    if raw or instance.pk is None:
        return
    old = Issue.objects.filter(pk=instance.pk).first()
    instance._audit_old = _snapshot(old) if old else None


@receiver(post_save, sender=Issue)
def write_audit_trail(sender, instance, created, raw=False, **kwargs):
    if raw:
        return
    actor = get_current_actor()
    actor_name = actor.username if actor else 'system'
    ref = _ticket_ref(instance)

    if created:
        AuditLog.objects.create(
            issue=instance, issue_ref=ref, actor=actor, actor_name=actor_name,
            action=AuditAction.CREATED, field='', new_value=instance.title,
        )
        if instance.assignee_id:
            notify_users([instance.assignee], f"{ref} was assigned to you: {instance.title}",
                         NotificationType.ASSIGNED, issue=instance, actor=actor)
        return

    old = getattr(instance, '_audit_old', None)
    if not old:
        return
    instance._audit_old = None
    new = _snapshot(instance)
    changed = [field for field in TRACKED_FIELDS if old[field] != new[field]]
    if not changed:
        return

    AuditLog.objects.bulk_create([
        AuditLog(
            issue=instance, issue_ref=ref, actor=actor, actor_name=actor_name,
            action=AuditAction.UPDATED, field=FIELD_LABELS.get(field, field),
            old_value=_display(field, old[field]), new_value=_display(field, new[field]),
        )
        for field in changed
    ])

    if 'assignee_id' in changed and instance.assignee_id:
        notify_users([instance.assignee], f"{ref} was assigned to you: {instance.title}",
                     NotificationType.ASSIGNED, issue=instance, actor=actor)
    if 'status' in changed:
        notify_users([instance.reporter, instance.assignee],
                     f"{ref} moved from {old['status']} to {new['status']}",
                     NotificationType.STATUS_CHANGED, issue=instance, actor=actor)

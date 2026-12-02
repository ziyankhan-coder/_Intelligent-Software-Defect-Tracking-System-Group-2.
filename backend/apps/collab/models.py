from django.db import models
from django.conf import settings

class Project(models.Model):
    """
    Project model grouping issues, sprints, and team members.
    """
    name = models.CharField(max_length=150, unique=True)
    key = models.CharField(max_length=10, unique=True, help_text="Short uppercase prefix, e.g. BF, SEC")
    description = models.TextField(blank=True, default='')
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name='created_projects'
    )
    members = models.ManyToManyField(
        settings.AUTH_USER_MODEL,
        through='ProjectMembership',
        related_name='assigned_projects'
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.name} ({self.key})"


class ProjectMembershipRole(models.TextChoices):
    LEAD = 'LEAD', 'Project Lead'
    DEVELOPER = 'DEVELOPER', 'Developer'
    QA = 'QA', 'QA Engineer'
    VIEWER = 'VIEWER', 'Observer'


class ProjectMembership(models.Model):
    """
    Project-User relationship tracking role inside the project.
    """
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='memberships')
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='project_memberships')
    role = models.CharField(
        max_length=20,
        choices=ProjectMembershipRole.choices,
        default=ProjectMembershipRole.DEVELOPER
    )
    joined_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('project', 'user')
        ordering = ['-joined_at']

    def __str__(self):
        return f"{self.user.username} -> {self.project.name} as {self.get_role_display()}"


# ---------------------------------------------------------------------------
# Milestone 2 (Weeks 3-4) - collaboration, audit trail, notifications, releases
# Owner: Nandhini
# ---------------------------------------------------------------------------
import os
import uuid


def attachment_upload_path(instance, filename):
    """Store uploads under a random name so user-supplied names never touch the disk path."""
    extension = os.path.splitext(filename)[1].lower()
    return f'attachments/issue_{instance.issue_id}/{uuid.uuid4().hex}{extension}'


class IssueComment(models.Model):
    """
    Threaded comment on an issue. Replies are one level deep: a reply to a reply
    is attached to the top-level comment (the API enforces this).
    """
    issue = models.ForeignKey('issues.Issue', on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='issue_comments'
    )
    parent = models.ForeignKey(
        'self', on_delete=models.CASCADE, null=True, blank=True, related_name='replies'
    )
    body = models.TextField()
    is_edited = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['created_at', 'id']
        indexes = [models.Index(fields=['issue', 'created_at'])]

    def __str__(self):
        return f"Comment #{self.pk} on issue {self.issue_id}"


class IssueAttachment(models.Model):
    """Screenshot / error log uploaded to an issue (validated in the serializer)."""
    issue = models.ForeignKey('issues.Issue', on_delete=models.CASCADE, related_name='attachments')
    uploader = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='issue_attachments'
    )
    file = models.FileField(upload_to=attachment_upload_path, max_length=255)
    original_name = models.CharField(max_length=255)
    content_type = models.CharField(max_length=100, blank=True, default='')
    size = models.PositiveIntegerField(default=0, help_text="Size in bytes.")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']

    def __str__(self):
        return f"{self.original_name} (issue {self.issue_id})"

    def delete(self, *args, **kwargs):
        storage, name = self.file.storage, self.file.name
        result = super().delete(*args, **kwargs)
        if name:
            storage.delete(name)
        return result


class AuditAction(models.TextChoices):
    CREATED = 'CREATED', 'Created'
    UPDATED = 'UPDATED', 'Updated'


class AuditLog(models.Model):
    """
    Append-only history of issue changes: who changed which field from what to what.
    Written automatically by Django signals (see signals.py); rows cannot be edited.
    The issue and actor links use SET_NULL, with text snapshots kept, so history
    survives deletion of the issue or user.
    """
    issue = models.ForeignKey(
        'issues.Issue', on_delete=models.SET_NULL, null=True, related_name='audit_logs'
    )
    issue_ref = models.CharField(max_length=40, blank=True, default='', help_text="Ticket key at the time, e.g. BF-12")
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='audit_actions'
    )
    actor_name = models.CharField(max_length=150, blank=True, default='', help_text="'system' when no user was involved")
    action = models.CharField(max_length=20, choices=AuditAction.choices, default=AuditAction.UPDATED)
    field = models.CharField(max_length=50, blank=True, default='')
    old_value = models.TextField(blank=True, default='')
    new_value = models.TextField(blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [models.Index(fields=['issue', '-created_at'])]

    def save(self, *args, **kwargs):
        if not self._state.adding:
            raise PermissionError("Audit log entries are immutable.")
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.issue_ref} {self.field}: {self.old_value!r} -> {self.new_value!r}"


class NotificationType(models.TextChoices):
    ASSIGNED = 'ASSIGNED', 'Assigned to you'
    STATUS_CHANGED = 'STATUS_CHANGED', 'Status changed'
    COMMENTED = 'COMMENTED', 'New comment'
    MERGED = 'MERGED', 'Merged as duplicate'
    RELEASE = 'RELEASE', 'Release update'


class Notification(models.Model):
    """In-app notification shown in the navbar bell."""
    recipient = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name='notifications')
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name='+'
    )
    issue = models.ForeignKey('issues.Issue', on_delete=models.CASCADE, null=True, blank=True, related_name='notifications')
    notification_type = models.CharField(max_length=20, choices=NotificationType.choices)
    message = models.CharField(max_length=300)
    is_read = models.BooleanField(default=False)
    read_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at', '-id']
        indexes = [models.Index(fields=['recipient', 'is_read', '-created_at'])]

    def __str__(self):
        return f"{self.notification_type} -> {self.recipient_id}"


class ReleaseStatus(models.TextChoices):
    PLANNED = 'PLANNED', 'Planned'
    RELEASED = 'RELEASED', 'Released'


class Release(models.Model):
    """A software release milestone (e.g. v1.0) that groups the issues fixed in it."""
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name='releases')
    version = models.CharField(max_length=30, help_text="e.g. v1.0 or 1.1.0")
    name = models.CharField(max_length=150, blank=True, default='')
    description = models.TextField(blank=True, default='')
    status = models.CharField(max_length=20, choices=ReleaseStatus.choices, default=ReleaseStatus.PLANNED)
    release_date = models.DateField(null=True, blank=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, related_name='created_releases'
    )
    issues = models.ManyToManyField('issues.Issue', blank=True, related_name='releases')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['-created_at', '-id']
        unique_together = ('project', 'version')

    def __str__(self):
        return f"{self.project.key} {self.version}"

"""Serializers for comments, attachments, audit history, merge, notifications and releases."""

import os
import re
import mimetypes

from django.conf import settings
from django.contrib.auth import get_user_model
from rest_framework import serializers

from apps.issues.models import Issue
from .models import (
    AuditLog, IssueAttachment, IssueComment, Notification, Release,
)

User = get_user_model()

# Limits (Naren's Docker/media config should keep these in sync)
ATTACHMENT_MAX_BYTES = getattr(settings, 'ATTACHMENT_MAX_BYTES', 10 * 1024 * 1024)
ALLOWED_ATTACHMENT_EXTENSIONS = getattr(settings, 'ATTACHMENT_ALLOWED_EXTENSIONS', (
    'png', 'jpg', 'jpeg', 'gif', 'webp', 'txt', 'log', 'pdf', 'json', 'csv', 'md',
))
MAX_COMMENT_LENGTH = 5000


class UserBriefSerializer(serializers.ModelSerializer):
    """Minimal public user info (no e-mail) for comments, history and notifications."""
    class Meta:
        model = User
        fields = ('id', 'username', 'first_name', 'last_name', 'role')
        read_only_fields = fields


# ------------------------------------------------------------------- comments
class CommentSerializer(serializers.ModelSerializer):
    author_detail = UserBriefSerializer(source='author', read_only=True)
    replies = serializers.SerializerMethodField()
    parent = serializers.PrimaryKeyRelatedField(
        queryset=IssueComment.objects.all(), required=False, allow_null=True
    )

    class Meta:
        model = IssueComment
        fields = ('id', 'issue', 'parent', 'body', 'author', 'author_detail', 'is_edited',
                  'replies', 'created_at', 'updated_at')
        read_only_fields = ('id', 'issue', 'author', 'is_edited', 'created_at', 'updated_at')

    def get_replies(self, obj):
        if obj.parent_id is not None:
            return []
        # .all() reuses the prefetched replies (no extra query per comment)
        return CommentReplySerializer(obj.replies.all(), many=True, context=self.context).data

    def validate_body(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Comment cannot be empty.")
        if len(value) > MAX_COMMENT_LENGTH:
            raise serializers.ValidationError(f"Comment is too long (max {MAX_COMMENT_LENGTH} characters).")
        return value

    def validate_parent(self, parent):
        issue = self.context.get('issue')
        if parent is not None and issue is not None and parent.issue_id != issue.pk:
            raise serializers.ValidationError("Parent comment belongs to a different issue.")
        # Threads are one level deep: replying to a reply attaches to the top-level comment
        if parent is not None and parent.parent_id is not None:
            return parent.parent
        return parent


class CommentReplySerializer(CommentSerializer):
    class Meta(CommentSerializer.Meta):
        fields = ('id', 'issue', 'parent', 'body', 'author', 'author_detail', 'is_edited',
                  'created_at', 'updated_at')


class CommentEditSerializer(serializers.ModelSerializer):
    class Meta:
        model = IssueComment
        fields = ('body',)

    def validate_body(self, value):
        return CommentSerializer().validate_body(value)


# ---------------------------------------------------------------- attachments
class AttachmentSerializer(serializers.ModelSerializer):
    uploader_detail = UserBriefSerializer(source='uploader', read_only=True)
    download_url = serializers.SerializerMethodField()
    file = serializers.FileField(write_only=True)

    class Meta:
        model = IssueAttachment
        fields = ('id', 'issue', 'file', 'original_name', 'content_type', 'size',
                  'uploader', 'uploader_detail', 'download_url', 'created_at')
        read_only_fields = ('id', 'issue', 'original_name', 'content_type', 'size',
                            'uploader', 'created_at')

    def get_download_url(self, obj):
        request = self.context.get('request')
        path = f"/api/v1/bugs/{obj.issue_id}/attachments/{obj.pk}/download/"
        return request.build_absolute_uri(path) if request else path

    def validate_file(self, upload):
        if upload.size == 0:
            raise serializers.ValidationError("The uploaded file is empty.")
        if upload.size > ATTACHMENT_MAX_BYTES:
            raise serializers.ValidationError(
                f"File too large ({upload.size} bytes). Maximum is {ATTACHMENT_MAX_BYTES // (1024 * 1024)} MB.")
        name = clean_filename(upload.name)
        extension = os.path.splitext(name)[1].lstrip('.').lower()
        if extension not in ALLOWED_ATTACHMENT_EXTENSIONS:
            raise serializers.ValidationError(
                f"File type '.{extension}' is not allowed. Allowed: {', '.join(ALLOWED_ATTACHMENT_EXTENSIONS)}.")
        return upload

    def create(self, validated_data):
        upload = validated_data['file']
        name = clean_filename(upload.name)
        validated_data['original_name'] = name
        # Content type comes from the extension, never from what the client claims
        validated_data['content_type'] = mimetypes.guess_type(name)[0] or 'application/octet-stream'
        validated_data['size'] = upload.size
        return super().create(validated_data)


def clean_filename(name):
    """Strip any path, control characters and odd symbols; keep it short."""
    name = os.path.basename((name or '').replace('\\', '/'))
    name = re.sub(r'[^\w.\- ]', '_', name).strip(' .')
    return (name or 'file')[-150:]


# ---------------------------------------------------------------- audit trail
class AuditLogSerializer(serializers.ModelSerializer):
    actor_detail = UserBriefSerializer(source='actor', read_only=True)
    action_display = serializers.CharField(source='get_action_display', read_only=True)

    class Meta:
        model = AuditLog
        fields = ('id', 'issue', 'issue_ref', 'actor', 'actor_name', 'actor_detail', 'action',
                  'action_display', 'field', 'old_value', 'new_value', 'created_at')
        read_only_fields = fields


# ---------------------------------------------------------------------- merge
class MergeSerializer(serializers.Serializer):
    """
    Two ways to call POST /bugs/<id>/merge/:
      {"duplicate_ids": [5, 9]}  -> <id> is the MASTER; the listed issues become its duplicates
      {"master_id": 3}           -> <id> is the DUPLICATE; it is linked to master #3
    """
    duplicate_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), required=False, allow_empty=False, max_length=50
    )
    master_id = serializers.IntegerField(min_value=1, required=False)

    def validate(self, attrs):
        if ('duplicate_ids' in attrs) == ('master_id' in attrs):
            raise serializers.ValidationError("Provide exactly one of 'duplicate_ids' or 'master_id'.")
        return attrs


# -------------------------------------------------------------- notifications
class NotificationSerializer(serializers.ModelSerializer):
    actor_detail = UserBriefSerializer(source='actor', read_only=True)
    type_display = serializers.CharField(source='get_notification_type_display', read_only=True)
    issue_title = serializers.CharField(source='issue.title', read_only=True, default=None)

    class Meta:
        model = Notification
        fields = ('id', 'notification_type', 'type_display', 'message', 'issue', 'issue_title',
                  'actor', 'actor_detail', 'is_read', 'read_at', 'created_at')
        read_only_fields = fields


# ------------------------------------------------------------------- releases
VERSION_PATTERN = re.compile(r'^v?\d+\.\d+(\.\d+)?([-+][A-Za-z0-9.]+)?$')


class ReleaseSerializer(serializers.ModelSerializer):
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    progress = serializers.SerializerMethodField()

    class Meta:
        model = Release
        fields = ('id', 'project', 'project_key', 'version', 'name', 'description', 'status',
                  'status_display', 'release_date', 'created_by', 'progress', 'created_at', 'updated_at')
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def validate_version(self, value):
        value = value.strip()
        if not VERSION_PATTERN.match(value):
            raise serializers.ValidationError("Version must look like v1.0, 1.1.0 or v2.0.0-beta.1.")
        return value

    def validate(self, attrs):
        project = attrs.get('project') or getattr(self.instance, 'project', None)
        version = attrs.get('version') or getattr(self.instance, 'version', None)
        if project and version:
            clash = Release.objects.filter(project=project, version__iexact=version)
            if self.instance:
                clash = clash.exclude(pk=self.instance.pk)
            if clash.exists():
                raise serializers.ValidationError({"version": "This project already has a release with that version."})
        if self.instance and 'project' in attrs and attrs['project'] != self.instance.project:
            raise serializers.ValidationError({"project": "A release cannot be moved to another project."})
        return attrs

    def get_progress(self, obj):
        # The view annotates these counts; fall back to queries if it did not
        total = getattr(obj, 'total_issues', None)
        if total is None:
            qs = obj.issues.all()
            total = qs.count()
            closed = qs.filter(status='CLOSED').count()
            critical_open = qs.filter(severity='CRITICAL').exclude(status='CLOSED').count()
        else:
            closed, critical_open = obj.closed_issues, obj.open_critical_issues
        return {
            'total': total,
            'closed': closed,
            'open': total - closed,
            'open_critical': critical_open,
            'percent_complete': round(100 * closed / total, 1) if total else 0.0,
        }


class ReleaseIssuesSerializer(serializers.Serializer):
    issue_ids = serializers.ListField(
        child=serializers.IntegerField(min_value=1), allow_empty=False, max_length=200
    )

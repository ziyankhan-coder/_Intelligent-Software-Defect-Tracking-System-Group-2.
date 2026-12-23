"""
Week 3 collaboration APIs (Nandhini): comments, attachments, audit history, duplicate merge.
Week 4 APIs (notifications, releases) are in the second half of this file.
"""

from django.db import transaction
from django.db.models import Count, Prefetch, Q
from django.http import FileResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.issues.models import Issue
from apps.issues.permissions import is_admin_or_manager
from .access import (
    can_contribute, can_manage_project, can_triage, get_visible_issue, visible_issues,
)
from .api_serializers import (
    AttachmentSerializer, AuditLogSerializer, CommentEditSerializer, CommentSerializer,
    MergeSerializer, NotificationSerializer, ReleaseIssuesSerializer, ReleaseSerializer,
)
from .models import (
    AuditLog, IssueAttachment, IssueComment, Notification, NotificationType, Release,
)
from .notifications import notify_users
from .pagination import CollabPagination

READ_ONLY_MESSAGE = "Project observers have read-only access."


# ------------------------------------------------------------------- comments
class IssueCommentListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/v1/bugs/<id>/comments/  - threaded comments (top-level comments with nested replies)
    POST /api/v1/bugs/<id>/comments/  - add a comment, or a reply with {"parent": <comment id>}
    """
    serializer_class = CommentSerializer
    pagination_class = CollabPagination

    def get_issue(self):
        if not hasattr(self, '_issue'):
            self._issue = get_visible_issue(self.request.user, self.kwargs['pk'])
        return self._issue

    def get_serializer_context(self):
        context = super().get_serializer_context()
        context['issue'] = self.get_issue()
        return context

    def get_queryset(self):
        issue = self.get_issue()
        replies = IssueComment.objects.select_related('author').order_by('created_at', 'id')
        return (
            IssueComment.objects.filter(issue=issue, parent__isnull=True)
            .select_related('author')
            .prefetch_related(Prefetch('replies', queryset=replies))
        )

    def perform_create(self, serializer):
        issue = self.get_issue()
        if not can_contribute(self.request.user, issue.project):
            raise PermissionDenied(READ_ONLY_MESSAGE)
        comment = serializer.save(issue=issue, author=self.request.user)

        recipients = [issue.reporter, issue.assignee]
        if comment.parent_id:
            recipients.append(comment.parent.author)
        notify_users(
            recipients, f"{self.request.user.username} commented on {issue.project.key}-{issue.pk}: {issue.title}",
            NotificationType.COMMENTED, issue=issue, actor=self.request.user,
        )


class IssueCommentDetailView(APIView):
    """
    PATCH  /api/v1/bugs/<id>/comments/<comment_id>/ - edit your own comment
    DELETE /api/v1/bugs/<id>/comments/<comment_id>/ - delete your own comment (Managers/Admins can delete any)
    """

    def get_comment(self, request, pk, comment_id):
        issue = get_visible_issue(request.user, pk)
        return get_object_or_404(IssueComment.objects.select_related('author'), pk=comment_id, issue=issue)

    def patch(self, request, pk, comment_id):
        comment = self.get_comment(request, pk, comment_id)
        if comment.author_id != request.user.id:
            raise PermissionDenied("You can only edit your own comments.")
        serializer = CommentEditSerializer(comment, data=request.data)
        serializer.is_valid(raise_exception=True)
        comment.body = serializer.validated_data['body']
        comment.is_edited = True
        comment.save(update_fields=['body', 'is_edited', 'updated_at'])
        return Response(CommentSerializer(comment, context={'request': request}).data)

    def delete(self, request, pk, comment_id):
        comment = self.get_comment(request, pk, comment_id)
        if comment.author_id != request.user.id and not is_admin_or_manager(request.user):
            raise PermissionDenied("You can only delete your own comments.")
        comment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------- attachments
class IssueAttachmentListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/v1/bugs/<id>/attachments/  - list files
    POST /api/v1/bugs/<id>/attachments/  - multipart upload, form field "file"
         (max 10 MB; png, jpg, jpeg, gif, webp, txt, log, pdf, json, csv, md)
    """
    serializer_class = AttachmentSerializer
    parser_classes = [MultiPartParser, FormParser]
    pagination_class = CollabPagination

    def get_queryset(self):
        issue = get_visible_issue(self.request.user, self.kwargs['pk'])
        return IssueAttachment.objects.filter(issue=issue).select_related('uploader')

    def perform_create(self, serializer):
        issue = get_visible_issue(self.request.user, self.kwargs['pk'])
        if not can_contribute(self.request.user, issue.project):
            raise PermissionDenied(READ_ONLY_MESSAGE)
        serializer.save(issue=issue, uploader=self.request.user)


class IssueAttachmentDetailView(APIView):
    """DELETE /api/v1/bugs/<id>/attachments/<attachment_id>/ - uploader, Manager or Admin."""

    def delete(self, request, pk, attachment_id):
        issue = get_visible_issue(request.user, pk)
        attachment = get_object_or_404(IssueAttachment, pk=attachment_id, issue=issue)
        if attachment.uploader_id != request.user.id and not is_admin_or_manager(request.user):
            raise PermissionDenied("You can only delete files you uploaded.")
        attachment.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class IssueAttachmentDownloadView(APIView):
    """GET /api/v1/bugs/<id>/attachments/<attachment_id>/download/ - always sent as a download."""

    def get(self, request, pk, attachment_id):
        issue = get_visible_issue(request.user, pk)
        attachment = get_object_or_404(IssueAttachment, pk=attachment_id, issue=issue)
        try:
            handle = attachment.file.open('rb')
        except FileNotFoundError:
            return Response({"detail": "The file is no longer available."}, status=status.HTTP_404_NOT_FOUND)
        response = FileResponse(
            handle, as_attachment=True, filename=attachment.original_name,
            content_type=attachment.content_type or 'application/octet-stream',
        )
        response['X-Content-Type-Options'] = 'nosniff'
        return response


# -------------------------------------------------------------- audit history
class IssueHistoryView(generics.ListAPIView):
    """GET /api/v1/bugs/<id>/history/ - chronological audit trail (newest first, ?ordering=created_at for oldest first)."""
    serializer_class = AuditLogSerializer
    pagination_class = CollabPagination

    def get_queryset(self):
        issue = get_visible_issue(self.request.user, self.kwargs['pk'])
        queryset = AuditLog.objects.filter(issue=issue).select_related('actor')
        field = self.request.query_params.get('field')
        if field:
            queryset = queryset.filter(field=field)
        if self.request.query_params.get('ordering') == 'created_at':
            queryset = queryset.order_by('created_at', 'id')
        return queryset


# ---------------------------------------------------------------------- merge
class IssueMergeView(APIView):
    """
    POST /api/v1/bugs/<id>/merge/
      {"duplicate_ids": [5, 9]}  -> <id> is the master, the listed issues are linked to it
      {"master_id": 3}           -> <id> is the duplicate, linked to master #3
    Allowed for Managers, Admins, project Leads and QA testers of the project.
    Duplicates keep their status; they are marked is_duplicate and point to the master.
    Merging is idempotent: repeating a merge that already exists changes nothing.
    """

    def post(self, request, pk):
        issue = get_visible_issue(request.user, pk)
        serializer = MergeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        if 'master_id' in serializer.validated_data:
            master = get_visible_issue(request.user, serializer.validated_data['master_id'])
            duplicates = [issue]
        else:
            master = issue
            wanted = set(serializer.validated_data['duplicate_ids'])
            duplicates = list(visible_issues(request.user).filter(pk__in=wanted))
            missing = wanted - {d.pk for d in duplicates}
            if missing:
                raise ValidationError({"duplicate_ids": f"Issues not found: {sorted(missing)}"})

        if not can_triage(request.user, master.project):
            raise PermissionDenied("Only Managers, Admins, project Leads and QA testers can merge duplicates.")
        if master.is_duplicate:
            raise ValidationError({"detail": f"#{master.pk} is itself a duplicate of #{master.duplicate_of_id}; merge into that issue instead."})

        for duplicate in duplicates:
            if duplicate.pk == master.pk:
                raise ValidationError({"detail": "An issue cannot be merged into itself."})
            if duplicate.project_id != master.project_id:
                raise ValidationError({"detail": f"#{duplicate.pk} belongs to a different project than #{master.pk}."})
            if duplicate.is_duplicate and duplicate.duplicate_of_id not in (None, master.pk):
                raise ValidationError({"detail": f"#{duplicate.pk} is already a duplicate of #{duplicate.duplicate_of_id}."})

        merged, already = [], []
        with transaction.atomic():
            for duplicate in duplicates:
                if duplicate.is_duplicate and duplicate.duplicate_of_id == master.pk:
                    already.append(duplicate.pk)
                    continue
                # Anything that pointed at this duplicate now points at the master (no chains)
                for child in Issue.objects.filter(duplicate_of=duplicate):
                    child.duplicate_of = master
                    child.save()
                duplicate.is_duplicate = True
                duplicate.duplicate_of = master
                duplicate.save()
                merged.append(duplicate.pk)
                notify_users(
                    [duplicate.reporter, duplicate.assignee, master.assignee],
                    f"{duplicate.project.key}-{duplicate.pk} was merged as a duplicate of {master.project.key}-{master.pk}",
                    NotificationType.MERGED, issue=master, actor=request.user,
                )

        return Response({
            "master": master.pk,
            "merged": merged,
            "already_merged": already,
            "duplicates_of_master": list(master.duplicates.values_list('pk', flat=True)),
        }, status=status.HTTP_200_OK)


# -------------------------------------------------------------- notifications
class NotificationListView(generics.ListAPIView):
    """
    GET /api/v1/notifications/            - your notifications, newest first, with "unread_count"
    GET /api/v1/notifications/?unread=true - only unread ones
    """
    serializer_class = NotificationSerializer
    pagination_class = CollabPagination

    def get_queryset(self):
        queryset = Notification.objects.filter(recipient=self.request.user).select_related('actor', 'issue')
        if str(self.request.query_params.get('unread', '')).lower() in ('true', '1', 'yes'):
            queryset = queryset.filter(is_read=False)
        return queryset

    def list(self, request, *args, **kwargs):
        response = super().list(request, *args, **kwargs)
        response.data['unread_count'] = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return response


class NotificationUnreadCountView(APIView):
    """GET /api/v1/notifications/unread-count/ - cheap call for the navbar bell badge."""

    def get(self, request):
        return Response({'unread_count': Notification.objects.filter(recipient=request.user, is_read=False).count()})


class NotificationMarkReadView(APIView):
    """
    PATCH /api/v1/notifications/<id>/mark-read/  - mark one notification read
    PATCH /api/v1/notifications/mark-read/       - mark all read, or only {"ids": [1, 2]}
    You can only change your own notifications.
    """

    def patch(self, request, pk=None):
        unread = Notification.objects.filter(recipient=request.user, is_read=False)
        if pk is not None:
            get_object_or_404(Notification, pk=pk, recipient=request.user)  # 404 for other people's
            unread = unread.filter(pk=pk)
        elif request.data.get('ids') is not None:
            ids = request.data.get('ids')
            if not isinstance(ids, list) or not all(isinstance(i, int) and not isinstance(i, bool) for i in ids):
                raise ValidationError({"ids": "Must be a list of notification ids."})
            unread = unread.filter(pk__in=ids)
        updated = unread.update(is_read=True, read_at=timezone.now())
        remaining = Notification.objects.filter(recipient=request.user, is_read=False).count()
        return Response({'updated': updated, 'unread_count': remaining})


# ------------------------------------------------------------------- releases
def release_queryset(user):
    """Releases the user may see, with issue counts computed in one query."""
    queryset = Release.objects.select_related('project').annotate(
        total_issues=Count('issues', distinct=True),
        closed_issues=Count('issues', filter=Q(issues__status='CLOSED'), distinct=True),
        open_critical_issues=Count(
            'issues', filter=Q(issues__severity='CRITICAL') & ~Q(issues__status='CLOSED'), distinct=True),
    ).order_by('-created_at', '-id')
    if not is_admin_or_manager(user):
        queryset = queryset.filter(project__members=user)
    return queryset


class ReleaseListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/v1/releases/?project=<id>&status=PLANNED|RELEASED - list releases with progress counts
    POST /api/v1/releases/  - create a release such as v1.0 (Managers, Admins, project Leads)
    """
    serializer_class = ReleaseSerializer
    pagination_class = CollabPagination

    def get_queryset(self):
        queryset = release_queryset(self.request.user)
        project = self.request.query_params.get('project')
        release_status = self.request.query_params.get('status')
        if project:
            queryset = queryset.filter(project_id=project)
        if release_status:
            queryset = queryset.filter(status=release_status)
        return queryset

    def perform_create(self, serializer):
        project = serializer.validated_data['project']
        if not can_manage_project(self.request.user, project):
            raise PermissionDenied("Only Managers, Admins and project Leads can create releases.")
        serializer.save(created_by=self.request.user)


class ReleaseDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET    /api/v1/releases/<id>/  - release with progress (total / closed / open / open critical / % complete)
    PATCH  /api/v1/releases/<id>/  - edit; setting status=RELEASED stamps today's date and notifies the people on its issues
    DELETE /api/v1/releases/<id>/  - delete (the issues themselves are kept)
    """
    serializer_class = ReleaseSerializer

    def get_queryset(self):
        return release_queryset(self.request.user)

    def update(self, request, *args, **kwargs):
        release = self.get_object()
        if not can_manage_project(request.user, release.project):
            raise PermissionDenied("Only Managers, Admins and project Leads can edit releases.")
        was_released = release.status == 'RELEASED'
        response = super().update(request, *args, **kwargs)
        release.refresh_from_db()
        if release.status == 'RELEASED' and not was_released:
            if release.release_date is None:
                release.release_date = timezone.localdate()
                release.save(update_fields=['release_date', 'updated_at'])
            people = set()
            for issue in release.issues.select_related('reporter', 'assignee'):
                people.update([issue.reporter, issue.assignee])
            notify_users(people, f"Release {release.project.key} {release.version} was published",
                         NotificationType.RELEASE, actor=request.user)
            response.data = ReleaseSerializer(release_queryset(request.user).get(pk=release.pk)).data
        return response

    def perform_destroy(self, instance):
        if not can_manage_project(self.request.user, instance.project):
            raise PermissionDenied("Only Managers, Admins and project Leads can delete releases.")
        instance.delete()


class ReleaseIssuesView(APIView):
    """
    GET  /api/v1/releases/<id>/issues/  - issues tagged with this release
    POST /api/v1/releases/<id>/issues/  - {"issue_ids": [1, 2]} tag issues (must be in the same project)
    """

    def get_release(self, request, pk):
        return get_object_or_404(release_queryset(request.user), pk=pk)

    def get(self, request, pk):
        from apps.issues.serializers import IssueListSerializer
        release = self.get_release(request, pk)
        issues = release.issues.select_related('project', 'reporter', 'assignee').order_by('-created_at', '-id')
        return Response(IssueListSerializer(issues, many=True).data)

    def post(self, request, pk):
        release = self.get_release(request, pk)
        if not can_manage_project(request.user, release.project):
            raise PermissionDenied("Only Managers, Admins and project Leads can tag issues to a release.")
        serializer = ReleaseIssuesSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        wanted = set(serializer.validated_data['issue_ids'])
        found = list(visible_issues(request.user).filter(pk__in=wanted, project=release.project))
        missing = wanted - {i.pk for i in found}
        if missing:
            raise ValidationError({"issue_ids": f"Not found in project {release.project.key}: {sorted(missing)}"})
        release.issues.add(*found)
        return Response(ReleaseSerializer(release_queryset(request.user).get(pk=release.pk)).data)


class ReleaseIssueRemoveView(APIView):
    """DELETE /api/v1/releases/<id>/issues/<issue_id>/ - untag an issue from the release."""

    def delete(self, request, pk, issue_id):
        release = get_object_or_404(release_queryset(request.user), pk=pk)
        if not can_manage_project(request.user, release.project):
            raise PermissionDenied("Only Managers, Admins and project Leads can untag issues.")
        issue = get_object_or_404(release.issues, pk=issue_id)
        release.issues.remove(issue)
        return Response(status=status.HTTP_204_NO_CONTENT)

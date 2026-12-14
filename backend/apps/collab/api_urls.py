"""Week 3-4 collab endpoints, mounted at /api/v1/ (see bugflow/urls.py)."""

from django.urls import path

from . import api_views as v
from .readiness import ReleaseReadinessView

urlpatterns = [
    # Comments, attachments, history, merge - all under an issue
    path('bugs/<int:pk>/comments/', v.IssueCommentListCreateView.as_view(), name='issue_comments'),
    path('bugs/<int:pk>/comments/<int:comment_id>/', v.IssueCommentDetailView.as_view(), name='issue_comment_detail'),
    path('bugs/<int:pk>/attachments/', v.IssueAttachmentListCreateView.as_view(), name='issue_attachments'),
    path('bugs/<int:pk>/attachments/<int:attachment_id>/', v.IssueAttachmentDetailView.as_view(), name='issue_attachment_detail'),
    path('bugs/<int:pk>/attachments/<int:attachment_id>/download/', v.IssueAttachmentDownloadView.as_view(), name='issue_attachment_download'),
    path('bugs/<int:pk>/history/', v.IssueHistoryView.as_view(), name='issue_history'),
    path('bugs/<int:pk>/merge/', v.IssueMergeView.as_view(), name='issue_merge'),

    # In-app notifications
    path('notifications/', v.NotificationListView.as_view(), name='notifications'),
    path('notifications/unread-count/', v.NotificationUnreadCountView.as_view(), name='notifications_unread_count'),
    path('notifications/mark-read/', v.NotificationMarkReadView.as_view(), name='notifications_mark_all_read'),
    path('notifications/<int:pk>/mark-read/', v.NotificationMarkReadView.as_view(), name='notification_mark_read'),

    # Releases
    path('releases/', v.ReleaseListCreateView.as_view(), name='releases'),
    path('releases/<int:pk>/', v.ReleaseDetailView.as_view(), name='release_detail'),
    path('releases/<int:pk>/readiness/', ReleaseReadinessView.as_view(), name='release_readiness'),
    path('releases/<int:pk>/issues/', v.ReleaseIssuesView.as_view(), name='release_issues'),
    path('releases/<int:pk>/issues/<int:issue_id>/', v.ReleaseIssueRemoveView.as_view(), name='release_issue_remove'),
]

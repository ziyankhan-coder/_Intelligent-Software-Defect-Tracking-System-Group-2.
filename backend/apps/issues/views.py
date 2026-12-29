"""
Issue Views - Weeks 1–3 (Ziyan, Backend Lead)
API endpoints for Issue CRUD, RBAC enforcement, Dashboard Summary,
Workflow State Machine transitions, Assignment, Reassignment, and Escalation.
"""

from rest_framework import generics, permissions, status
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView
from django.shortcuts import get_object_or_404
from datetime import timedelta
from django.db.models import Count
from django.db.models.functions import TruncDate
from django.utils import timezone
from apps.collab.models import ProjectMembershipRole
from .listing import (
    IssueExtraFilterBackend,
    IssueOrderingFilter,
    IssuePagination,
    IssueSearchFilter,
)
from .models import Issue, IssuePriority, IssueStatus
from .permissions import (
    IssueRBACPermission,
    has_broad_issue_access,
    get_project_membership_role,
    is_admin_or_manager,
)
from .serializers import (
    IssueAssignmentSerializer,
    IssueCreateSerializer,
    IssueDetailSerializer,
    IssueEscalationSerializer,
    IssueListSerializer,
    IssueTransitionSerializer,
    IssueUpdateSerializer,
)


def _visible_issue_queryset(user):
    """Return issues visible to user (all for Admin/Manager, member projects otherwise)."""
    queryset = Issue.objects.select_related('project', 'reporter', 'assignee', 'duplicate_of')
    if not is_admin_or_manager(user):
        queryset = queryset.filter(project__members=user)
    return queryset


def _can_modify_assignment(user, issue):
    """Check whether user may assign/reassign an issue (Admins, Managers, Leads, QA, or owner/reporter)."""
    if is_admin_or_manager(user):
        return True
    role = get_project_membership_role(user, issue.project)
    if role is None or role == ProjectMembershipRole.VIEWER:
        return False
    if has_broad_issue_access(user) or role == ProjectMembershipRole.LEAD:
        return True
    return issue.reporter_id == user.id or issue.assignee_id == user.id or issue.assignee_id is None


class IssueListCreateView(generics.ListCreateAPIView):
    """
    GET  /api/v1/bugs/     — List issues (with pagination, sorting, search & filters)
    POST /api/v1/bugs/     — Create a new issue (project members excluding VIEWER)
    """
    permission_classes = [IssueRBACPermission]
    # Pagination / sorting / search live in listing.py (Nandhini, Week 2)
    pagination_class = IssuePagination
    filter_backends = [IssueExtraFilterBackend, IssueSearchFilter, IssueOrderingFilter]
    search_fields = [
        'title', 'description', 'module', 'tags',
        'reporter__username', 'assignee__username',
        'project__name', 'project__key',
    ]
    ordering_fields = ['id', 'title', 'created_at', 'updated_at', 'severity', 'priority', 'status']
    ordering = ['-created_at']

    def get_serializer_class(self):
        if self.request.method == 'POST':
            return IssueCreateSerializer
        return IssueListSerializer

    def get_queryset(self):
        user = self.request.user
        queryset = Issue.objects.select_related(
            'project', 'reporter', 'assignee'
        )

        # Admins & Managers see all; others see issues from their projects
        if not is_admin_or_manager(user):
            queryset = queryset.filter(project__members=user)

        # Query parameter filters
        project_id = self.request.query_params.get('project')
        issue_status = self.request.query_params.get('status')
        severity = self.request.query_params.get('severity')
        priority = self.request.query_params.get('priority')
        issue_type = self.request.query_params.get('type') or self.request.query_params.get('issue_type')
        assignee_id = self.request.query_params.get('assignee')
        reporter_id = self.request.query_params.get('reporter')

        if project_id:
            queryset = queryset.filter(project_id=project_id)
        if issue_status:
            queryset = queryset.filter(status=issue_status)
        if severity:
            queryset = queryset.filter(severity=severity)
        if priority:
            queryset = queryset.filter(priority=priority)
        if issue_type:
            queryset = queryset.filter(issue_type=issue_type)
        if assignee_id:
            queryset = queryset.filter(assignee_id=assignee_id)
        if reporter_id:
            queryset = queryset.filter(reporter_id=reporter_id)

        return queryset


class IssueDetailView(generics.RetrieveUpdateDestroyAPIView):
    """
    GET    /api/v1/bugs/<id>/  — Retrieve issue details
    PATCH  /api/v1/bugs/<id>/  — Update issue fields (RBAC enforced)
    DELETE /api/v1/bugs/<id>/  — Delete an issue (Managers/Admins only)
    """
    permission_classes = [IssueRBACPermission]

    def get_queryset(self):
        return _visible_issue_queryset(self.request.user)

    def get_serializer_class(self):
        if self.request.method in ['PUT', 'PATCH']:
            return IssueUpdateSerializer
        return IssueDetailSerializer

    def update(self, request, *args, **kwargs):
        partial = kwargs.pop('partial', False)
        instance = self.get_object()
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(IssueDetailSerializer(serializer.instance).data)

    def perform_update(self, serializer):
        instance = serializer.save()
        # Auto-set resolved_at when status changes to CLOSED
        if instance.status == IssueStatus.CLOSED and not instance.resolved_at:
            instance.resolved_at = timezone.now()
            instance.save(update_fields=['resolved_at'])
        # Clear resolved_at when reopened
        elif instance.status == IssueStatus.REOPENED and instance.resolved_at:
            instance.resolved_at = None
            instance.save(update_fields=['resolved_at'])


class IssueSummaryView(APIView):
    """
    GET /api/v1/bugs/summary/
    Returns aggregated bug counts for the Dashboard.
    Used by Ramya's frontend Dashboard Summary Cards.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        queryset = Issue.objects.all()

        # Filter by user membership first so foreign project counts don't leak
        if not is_admin_or_manager(user):
            queryset = queryset.filter(project__members=user)

        # Filter by project if specified
        project_id = request.query_params.get('project')
        if project_id:
            queryset = queryset.filter(project_id=project_id)

        total = queryset.count()
        open_count = queryset.filter(status=IssueStatus.OPEN).count()
        in_progress = queryset.filter(status=IssueStatus.IN_PROGRESS).count()
        critical = queryset.filter(severity='CRITICAL').count()
        resolved = queryset.filter(status=IssueStatus.CLOSED).count()
        reopened = queryset.filter(status=IssueStatus.REOPENED).count()
        unassigned = queryset.filter(assignee__isnull=True).count()

        return Response({
            'total': total,
            'open': open_count,
            'in_progress': in_progress,
            'critical': critical,
            'resolved': resolved,
            'reopened': reopened,
            'unassigned': unassigned,
            'by_severity': {
                'critical': critical,
                'high': queryset.filter(severity='HIGH').count(),
                'medium': queryset.filter(severity='MEDIUM').count(),
                'low': queryset.filter(severity='LOW').count(),
                'trivial': queryset.filter(severity='TRIVIAL').count(),
            },
            'by_priority': {
                'urgent': queryset.filter(priority=IssuePriority.URGENT).count(),
                'high': queryset.filter(priority=IssuePriority.HIGH).count(),
                'medium': queryset.filter(priority=IssuePriority.MEDIUM).count(),
                'low': queryset.filter(priority=IssuePriority.LOW).count(),
            },
            'by_status': {
                'open': open_count,
                'triaged': queryset.filter(status=IssueStatus.TRIAGED).count(),
                'in_progress': in_progress,
                'code_review': queryset.filter(status=IssueStatus.CODE_REVIEW).count(),
                'qa_testing': queryset.filter(status=IssueStatus.QA_TESTING).count(),
                'closed': resolved,
                'reopened': reopened,
            }
        })


class IssueTransitionView(APIView):
    """
    POST/PATCH /api/v1/bugs/<id>/transition/
    Explicitly transition an issue through the strict Workflow State Machine.
    """
    permission_classes = [IssueRBACPermission]

    def _handle_transition(self, request, pk):
        issue = get_object_or_404(_visible_issue_queryset(request.user), pk=pk)
        self.check_object_permissions(request, issue)

        serializer = IssueTransitionSerializer(data=request.data, context={'issue': issue})
        serializer.is_valid(raise_exception=True)

        previous_status = issue.status
        target_status = serializer.validated_data['status']
        issue.transition_to(target_status)

        return Response({
            'message': f'Issue transitioned from {previous_status} to {target_status}.',
            'previous_status': previous_status,
            'status': issue.status,
            'issue': IssueDetailSerializer(issue).data,
        }, status=status.HTTP_200_OK)

    def post(self, request, pk):
        return self._handle_transition(request, pk)

    def patch(self, request, pk):
        return self._handle_transition(request, pk)


class BaseIssueAssignmentView(APIView):
    """Shared handler for Issue Assignment & Reassignment validating project membership."""
    permission_classes = [permissions.IsAuthenticated]
    require_existing_assignee = False
    allow_unassign = True

    def _handle_assignment(self, request, pk):
        issue = get_object_or_404(_visible_issue_queryset(request.user), pk=pk)

        if not _can_modify_assignment(request.user, issue):
            raise PermissionDenied("You do not have permission to assign or reassign this issue.")

        serializer = IssueAssignmentSerializer(
            data=request.data,
            context={
                'issue': issue,
                'require_existing_assignee': self.require_existing_assignee,
                'allow_unassign': self.allow_unassign,
            },
        )
        serializer.is_valid(raise_exception=True)

        previous_assignee = issue.assignee
        target_user = serializer.validated_data['target_user']
        reason = serializer.validated_data.get('reason', '')

        issue.assignee = target_user
        issue.save()

        action_word = 'reassigned' if self.require_existing_assignee else (
            'assigned' if target_user else 'unassigned'
        )
        return Response({
            'message': f'Issue {action_word} successfully.',
            'previous_assignee': previous_assignee.id if previous_assignee else None,
            'previous_assignee_username': previous_assignee.username if previous_assignee else None,
            'assignee': target_user.id if target_user else None,
            'assignee_username': target_user.username if target_user else None,
            'reason': reason,
            'issue': IssueDetailSerializer(issue).data,
        }, status=status.HTTP_200_OK)

    def post(self, request, pk):
        return self._handle_assignment(request, pk)

    def patch(self, request, pk):
        return self._handle_assignment(request, pk)


class IssueAssignView(BaseIssueAssignmentView):
    """POST/PATCH /api/v1/bugs/<id>/assign/ — Assign (or unassign) a project member."""
    require_existing_assignee = False
    allow_unassign = True


class IssueReassignView(BaseIssueAssignmentView):
    """POST/PATCH /api/v1/bugs/<id>/reassign/ — Reassign an already-assigned issue."""
    require_existing_assignee = True
    allow_unassign = False


class IssueEscalateView(APIView):
    """
    POST/PATCH /api/v1/bugs/<id>/escalate/
    Escalate an issue's priority/severity and optionally route it to a Project Lead or member.
    """
    permission_classes = [permissions.IsAuthenticated]

    def _handle_escalate(self, request, pk):
        issue = get_object_or_404(_visible_issue_queryset(request.user), pk=pk)

        if not is_admin_or_manager(request.user):
            role = get_project_membership_role(request.user, issue.project)
            if role is None or role == ProjectMembershipRole.VIEWER:
                raise PermissionDenied("Project observers (VIEWER) cannot escalate issues.")

        serializer = IssueEscalationSerializer(data=request.data, context={'issue': issue})
        serializer.is_valid(raise_exception=True)

        previous_priority = issue.priority
        previous_severity = issue.severity
        previous_assignee = issue.assignee

        issue.priority = serializer.validated_data['resolved_priority']
        if 'severity' in serializer.validated_data:
            issue.severity = serializer.validated_data['severity']

        target_user = serializer.validated_data.get('target_user')
        if target_user is None and serializer.validated_data.get('escalate_to_lead'):
            lead_membership = (
                issue.project.memberships
                .filter(role=ProjectMembershipRole.LEAD, user__is_active=True)
                .select_related('user')
                .first()
            )
            if lead_membership:
                target_user = lead_membership.user

        if target_user is not None:
            issue.assignee = target_user

        issue.save()

        # Notify project leads/managers about the escalation
        reason = serializer.validated_data.get('reason', '')
        try:
            from apps.collab.models import NotificationType
            from apps.collab.notifications import notify_users

            lead_users = [
                m.user for m in issue.project.memberships
                .filter(role=ProjectMembershipRole.LEAD, user__is_active=True)
                .select_related('user')
            ]
            msg = f"Escalated {issue.project.key}-{issue.pk} to {issue.priority}"
            if reason:
                msg = f"{msg}: {reason}"
            notify_users(
                lead_users,
                msg,
                NotificationType.STATUS_CHANGED,
                issue=issue,
                actor=request.user,
            )
        except Exception:
            pass

        return Response({
            'message': 'Issue escalated successfully.',
            'escalation': {
                'previous_priority': previous_priority,
                'new_priority': issue.priority,
                'previous_severity': previous_severity,
                'new_severity': issue.severity,
                'previous_assignee': previous_assignee.id if previous_assignee else None,
                'new_assignee': issue.assignee_id,
                'reason': reason,
            },
            'issue': IssueDetailSerializer(issue).data,
        }, status=status.HTTP_200_OK)

    def post(self, request, pk):
        return self._handle_escalate(request, pk)

    def patch(self, request, pk):
        return self._handle_escalate(request, pk)


class IssueAnalyticsView(APIView):
    """
    GET /api/v1/bugs/analytics/[?project=<id>]
    Real data for the Executive Quality Analytics page: KPI counts, severity
    distribution, defect categories (module), and a 30-day trend.
    Same visibility rules as the dashboard summary.
    """
    permission_classes = [permissions.IsAuthenticated]
    WINDOW_DAYS = 30

    def get(self, request):
        user = request.user
        queryset = Issue.objects.all()
        if not is_admin_or_manager(user):
            queryset = queryset.filter(project__members=user)
        project_id = request.query_params.get('project')
        if project_id:
            if not str(project_id).isdigit():
                return Response({'detail': 'Invalid project.'}, status=status.HTTP_400_BAD_REQUEST)
            queryset = queryset.filter(project_id=project_id)

        closed = IssueStatus.CLOSED
        total = queryset.count()
        resolved = queryset.filter(status=closed).count()
        open_count = total - resolved

        severity = {
            key.lower(): 0 for key in ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'TRIVIAL')
        }
        for row in queryset.values('severity').annotate(n=Count('id')):
            severity[str(row['severity']).lower()] = row['n']

        categories = {}
        for row in queryset.values('module', 'status').annotate(n=Count('id')):
            name = (row['module'] or '').strip() or 'Uncategorized'
            entry = categories.setdefault(name, {'category': name, 'open': 0, 'resolved': 0})
            entry['resolved' if row['status'] == closed else 'open'] += row['n']
        category_list = sorted(
            categories.values(), key=lambda c: (-(c['open'] + c['resolved']), c['category'])
        )

        today = timezone.localdate()
        start = today - timedelta(days=self.WINDOW_DAYS - 1)
        reported = {
            r['d']: r['n'] for r in queryset.filter(created_at__date__gte=start)
            .annotate(d=TruncDate('created_at')).values('d').annotate(n=Count('id'))
        }
        resolved_by_day = {
            r['d']: r['n'] for r in queryset.filter(resolved_at__date__gte=start)
            .annotate(d=TruncDate('resolved_at')).values('d').annotate(n=Count('id'))
        }
        # Backlog at the start of the window: created earlier and not yet resolved then.
        backlog = queryset.filter(created_at__date__lt=start).exclude(
            resolved_at__date__lt=start
        ).count()
        trend = []
        for offset in range(self.WINDOW_DAYS):
            day = start + timedelta(days=offset)
            rep, res = reported.get(day, 0), resolved_by_day.get(day, 0)
            backlog = max(0, backlog + rep - res)
            trend.append({
                'date': day.isoformat(),
                'label': day.strftime('%b %d').replace(' 0', ' '),
                'reported': rep,
                'resolved': res,
                'netOpen': backlog,
            })
        reported_30 = sum(d['reported'] for d in trend)
        resolved_30 = sum(d['resolved'] for d in trend)

        durations = [
            (resolved_at - created_at).total_seconds() / 3600
            for created_at, resolved_at in queryset.filter(
                status=closed, resolved_at__isnull=False
            ).values_list('created_at', 'resolved_at')
        ]
        avg_hours = round(sum(durations) / len(durations), 1) if durations else 0

        return Response({
            'kpis': {
                'totalDefects': total,
                'openDefects': open_count,
                'resolvedDefects': resolved,
                'criticalCount': queryset.exclude(status=closed).filter(severity='CRITICAL').count(),
                'resolutionRate30d': min(100, round(resolved_30 / reported_30 * 100)) if reported_30 else 0,
                'avgResolutionHours': avg_hours,
            },
            'severityDistribution': severity,
            'categories': category_list,
            'trend30d': trend,
            'generatedAt': timezone.now().isoformat(),
        })

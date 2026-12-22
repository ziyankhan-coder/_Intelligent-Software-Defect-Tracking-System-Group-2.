from django.db import transaction
from django.db.models import BooleanField, Count, Exists, OuterRef, Q, Sum, Value
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.collab.access import can_manage_project, visible_issues
from apps.collab.models import Project, ProjectMembershipRole
from apps.issues.models import Issue, IssueStatus
from apps.issues.permissions import is_admin_or_manager

from .models import Epic, IssuePlan, Sprint, SprintStatus, Story
from .serializers import (
    EpicSerializer, IssuePlanSerializer, SprintCompleteSerializer, SprintSerializer,
    StorySerializer, visible_projects,
)


def lock_project_for_planning(user, project_id):
    project = get_object_or_404(visible_projects(user).select_for_update(), pk=project_id)
    if not can_manage_project(user, project):
        raise PermissionDenied('Only an Admin, Manager, or Project Lead can change project planning.')
    return project


def sprint_metrics(sprint):
    if sprint.metrics_snapshot is not None:
        return sprint.metrics_snapshot
    closed = Q(issue_plans__issue__status=IssueStatus.CLOSED)
    totals = Sprint.objects.filter(pk=sprint.pk).values('id', 'metrics_snapshot').annotate(
        total_issues=Count('issue_plans'),
        completed_issues=Count('issue_plans', filter=closed),
        estimated_issues=Count('issue_plans__story_points'),
        total_story_points=Sum('issue_plans__story_points', default=0),
        velocity=Sum('issue_plans__story_points', filter=closed, default=0),
    ).get()
    totals.pop('id')
    snapshot = totals.pop('metrics_snapshot')
    if snapshot is not None:
        return snapshot
    totals['completion_rate'] = (
        round(totals['completed_issues'] * 100 / totals['total_issues'], 2)
        if totals['total_issues'] else 0.0
    )
    return totals


class ProjectFilter(serializers.Serializer):
    project = serializers.IntegerField(min_value=1, required=False)


class ScopedPlanningViewSet(viewsets.ModelViewSet):
    permission_classes = [IsAuthenticated]
    project_field = 'project'

    def get_queryset(self):
        projects = visible_projects(self.request.user)
        queryset = super().get_queryset().filter(**{f'{self.project_field}__in': projects})
        if self.action == 'list':
            filters = ProjectFilter(data=self.request.query_params)
            filters.is_valid(raise_exception=True)
            if 'project' in filters.validated_data:
                queryset = queryset.filter(**{self.project_field: filters.validated_data['project']})
        return queryset

    def get_project_id(self, instance):
        return instance.project_id

    def get_locked_object(self):
        obj = self.get_object()
        lock_project_for_planning(self.request.user, self.get_project_id(obj))
        return get_object_or_404(self.get_queryset(), pk=obj.pk)

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        instance = self.get_locked_object()
        self.check_editable(instance)
        serializer = self.get_serializer(instance, data=request.data, partial=kwargs.get('partial', False))
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @transaction.atomic
    def destroy(self, request, *args, **kwargs):
        instance = self.get_locked_object()
        self.check_editable(instance)
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def check_editable(self, instance):
        pass


class SprintViewSet(ScopedPlanningViewSet):
    queryset = Sprint.objects.select_related('project')
    serializer_class = SprintSerializer

    def get_queryset(self):
        queryset = super().get_queryset()
        if is_admin_or_manager(self.request.user):
            manageable = Value(True, output_field=BooleanField())
        else:
            manageable = Exists(Project.objects.filter(
                pk=OuterRef('project_id'),
                memberships__user=self.request.user,
                memberships__role=ProjectMembershipRole.LEAD,
            ))
        return queryset.annotate(can_manage=manageable)

    @transaction.atomic
    def perform_create(self, serializer):
        lock_project_for_planning(self.request.user, serializer.validated_data['project'].pk)
        serializer.save()

    def check_editable(self, sprint):
        if self.action == 'destroy' and sprint.status != SprintStatus.PLANNING:
            raise ValidationError({'status': 'Only planned sprints can be deleted.'})
        if sprint.status == SprintStatus.COMPLETED:
            raise ValidationError({'status': 'A completed sprint cannot be edited.'})

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def start(self, request, pk=None):
        sprint = self.get_locked_object()
        if sprint.status == SprintStatus.ACTIVE:
            return Response(self.get_serializer(sprint).data)
        if sprint.status != SprintStatus.PLANNING:
            raise ValidationError({'status': 'Only planned sprints can be started.'})
        if Sprint.objects.filter(project_id=sprint.project_id, status=SprintStatus.ACTIVE).exists():
            raise ValidationError({'status': 'Complete the active sprint for this project first.'})
        sprint.status = SprintStatus.ACTIVE
        sprint.started_at = timezone.now()
        sprint.save(update_fields=['status', 'started_at'])
        return Response(self.get_serializer(sprint).data)

    @action(detail=True, methods=['post'])
    @transaction.atomic
    def complete(self, request, pk=None):
        sprint = self.get_locked_object()
        if sprint.status == SprintStatus.COMPLETED:
            return Response(self.get_serializer(sprint).data)
        if sprint.status != SprintStatus.ACTIVE:
            raise ValidationError({'status': 'Only an active sprint can be completed.'})

        serializer = SprintCompleteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        target_id = serializer.validated_data.get('target_sprint')
        if target_id and not Sprint.objects.filter(
            pk=target_id, project_id=sprint.project_id, status=SprintStatus.PLANNING,
        ).exists():
            raise ValidationError({'target_sprint': 'Select a planned sprint in the same project.'})

        # Keep issue workflow statuses stable from the metrics snapshot through carry-over.
        issues = Issue.objects.filter(plan__sprint=sprint).select_for_update().order_by('pk')
        list(issues.values_list('pk', flat=True))
        sprint.metrics_snapshot = sprint_metrics(sprint)
        sprint.issue_plans.exclude(issue__status=IssueStatus.CLOSED).update(sprint_id=target_id)
        sprint.status = SprintStatus.COMPLETED
        sprint.completed_at = timezone.now()
        sprint.save(update_fields=['metrics_snapshot', 'status', 'completed_at'])
        return Response(self.get_serializer(sprint).data)

    @action(detail=True, methods=['get'])
    def metrics(self, request, pk=None):
        sprint = self.get_object()
        return Response({'sprint': sprint.pk, **sprint_metrics(sprint)})


class EpicViewSet(ScopedPlanningViewSet):
    queryset = Epic.objects.all()
    serializer_class = EpicSerializer

    @transaction.atomic
    def perform_create(self, serializer):
        lock_project_for_planning(self.request.user, serializer.validated_data['project'].pk)
        serializer.save()


class StoryViewSet(ScopedPlanningViewSet):
    queryset = Story.objects.select_related('epic')
    serializer_class = StorySerializer
    project_field = 'epic__project'

    def get_project_id(self, instance):
        return instance.epic.project_id

    @transaction.atomic
    def perform_create(self, serializer):
        epic = serializer.validated_data['epic']
        lock_project_for_planning(self.request.user, epic.project_id)
        serializer.save(epic=get_object_or_404(Epic, pk=epic.pk))


class IssuePlanView(APIView):
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def patch(self, request, pk):
        issue = get_object_or_404(visible_issues(request.user), pk=pk)
        project = lock_project_for_planning(request.user, issue.project_id)
        issue = get_object_or_404(Issue.objects.select_for_update(), pk=issue.pk)
        plan = IssuePlan.objects.filter(issue=issue).select_related('sprint').first() or IssuePlan(issue=issue)
        serializer = IssuePlanSerializer(plan, data=request.data, partial=True, context={'project': project})
        serializer.is_valid(raise_exception=True)
        target = serializer.validated_data.get('sprint', plan.sprint)
        if target != plan.sprint:
            if target and target.status == SprintStatus.COMPLETED:
                raise ValidationError({'sprint': 'Issues cannot be added to a completed sprint.'})
            if plan.sprint and plan.sprint.status == SprintStatus.COMPLETED and issue.is_resolved:
                raise ValidationError({'sprint': 'Closed issues stay in their completed sprint.'})
        serializer.save()
        return Response(serializer.data)

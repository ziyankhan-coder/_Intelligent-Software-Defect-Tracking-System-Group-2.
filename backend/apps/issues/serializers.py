"""
Issue Serializers - Weeks 1–3 (Ziyan, Backend Lead)
Handles validation and serialization for Issue CRUD, workflow state machine,
assignment/reassignment/escalation actions, and AI auto-classification hook.
"""

import logging
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied
from apps.collab.models import ProjectMembershipRole
from apps.users.serializers import UserDetailSerializer
from .models import Issue, IssueStatus, IssueSeverity, IssuePriority, IssueType
from .permissions import get_project_membership_role, is_admin_or_manager
from .workflow import get_allowed_transitions, validate_transition

logger = logging.getLogger(__name__)
User = get_user_model()

PRIORITY_LADDER = [
    IssuePriority.LOW,
    IssuePriority.MEDIUM,
    IssuePriority.HIGH,
    IssuePriority.URGENT,
]

SEVERITY_LADDER = [
    IssueSeverity.TRIVIAL,
    IssueSeverity.LOW,
    IssueSeverity.MEDIUM,
    IssueSeverity.HIGH,
    IssueSeverity.CRITICAL,
]


class IssueListSerializer(serializers.ModelSerializer):
    """
    Lightweight serializer for issue list views.
    """
    sprint = serializers.IntegerField(source='plan.sprint_id', read_only=True, default=None)
    story = serializers.IntegerField(source='plan.story_id', read_only=True, default=None)
    epic = serializers.IntegerField(source='plan.story.epic_id', read_only=True, default=None)
    story_points = serializers.IntegerField(source='plan.story_points', read_only=True, default=None)
    reporter_detail = UserDetailSerializer(source='reporter', read_only=True)
    assignee_detail = UserDetailSerializer(source='assignee', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    severity_display = serializers.CharField(source='get_severity_display', read_only=True)
    priority_display = serializers.CharField(source='get_priority_display', read_only=True)
    type_display = serializers.CharField(source='get_issue_type_display', read_only=True)

    class Meta:
        model = Issue
        fields = (
            'id', 'title', 'issue_type', 'type_display',
            'severity', 'severity_display', 'priority', 'priority_display',
            'status', 'status_display', 'module', 'tags',
            'project', 'project_name', 'project_key',
            'sprint', 'story', 'epic', 'story_points',
            'reporter', 'reporter_detail', 'assignee', 'assignee_detail',
            'is_duplicate', 'created_at', 'updated_at'
        )


class IssueDetailSerializer(serializers.ModelSerializer):
    """
    Full serializer for single-issue detail views.
    """
    sprint = serializers.IntegerField(source='plan.sprint_id', read_only=True, default=None)
    story = serializers.IntegerField(source='plan.story_id', read_only=True, default=None)
    epic = serializers.IntegerField(source='plan.story.epic_id', read_only=True, default=None)
    story_points = serializers.IntegerField(source='plan.story_points', read_only=True, default=None)
    sprint_name = serializers.CharField(source='plan.sprint.name', read_only=True, default=None)
    reporter_detail = UserDetailSerializer(source='reporter', read_only=True)
    assignee_detail = UserDetailSerializer(source='assignee', read_only=True)
    project_name = serializers.CharField(source='project.name', read_only=True)
    project_key = serializers.CharField(source='project.key', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    severity_display = serializers.CharField(source='get_severity_display', read_only=True)
    priority_display = serializers.CharField(source='get_priority_display', read_only=True)
    type_display = serializers.CharField(source='get_issue_type_display', read_only=True)
    duplicate_of_title = serializers.CharField(source='duplicate_of.title', read_only=True, default=None)
    allowed_transitions = serializers.SerializerMethodField()

    class Meta:
        model = Issue
        fields = (
            'id', 'title', 'description', 'reproduction_steps',
            'issue_type', 'type_display',
            'severity', 'severity_display', 'priority', 'priority_display',
            'status', 'status_display', 'allowed_transitions',
            'module', 'tags', 'environment',
            'project', 'project_name', 'project_key',
            'sprint', 'sprint_name', 'story', 'epic', 'story_points',
            'reporter', 'reporter_detail', 'assignee', 'assignee_detail',
            'is_duplicate', 'duplicate_of', 'duplicate_of_title',
            'created_at', 'updated_at', 'resolved_at'
        )
        read_only_fields = ('id', 'reporter', 'created_at', 'updated_at', 'resolved_at')

    def get_allowed_transitions(self, obj):
        return list(get_allowed_transitions(obj.status))


class IssueCreateSerializer(serializers.ModelSerializer):
    """
    Serializer for creating a new issue.
    Reporter is automatically set to the authenticated user.
    """
    class Meta:
        model = Issue
        fields = (
            'id', 'title', 'description', 'reproduction_steps',
            'issue_type', 'severity', 'priority',
            'module', 'tags', 'environment',
            'project', 'assignee'
        )

    def validate_title(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Issue title cannot be empty or whitespace.")
        return cleaned

    def validate_project(self, value):
        """Ensure the user has access to the project and is not a read-only observer."""
        user = self.context['request'].user
        if is_admin_or_manager(user):
            return value
        membership_role = get_project_membership_role(user, value)
        if membership_role is None:
            raise serializers.ValidationError("You are not a member of this project.")
        if membership_role == ProjectMembershipRole.VIEWER:
            raise PermissionDenied("Project observers (VIEWER) cannot create issues.")
        return value

    def validate(self, attrs):
        project = attrs.get('project')
        assignee = attrs.get('assignee')
        # D-07: Assignee must be a member of the project
        if project and assignee:
            if not project.members.filter(id=assignee.id).exists():
                raise serializers.ValidationError({"assignee": "Assignee must be a member of the project."})
        return attrs

    def _run_auto_classification(self, validated_data):
        """Invoke Sreevarshinii's AI triage service with graceful fallback."""
        try:
            from apps.ai_triage.services import triage_issue

            project = validated_data.get('project')
            return triage_issue(
                title=validated_data.get('title', ''),
                description=validated_data.get('description', ''),
                project_id=project.id if project else None,
                module_name=validated_data.get('module', ''),
                reproduction_steps=validated_data.get('reproduction_steps', ''),
            )
        except Exception as exc:  # pragma: no cover - defensive fallback
            logger.warning("AI triage auto-classification fallback triggered: %s", exc)
            return None

    def create(self, validated_data):
        validated_data['reporter'] = self.context['request'].user
        raw_input = self.initial_data if isinstance(self.initial_data, dict) else {}

        ai_result = self._run_auto_classification(validated_data)
        if ai_result:
            # Apply AI predictions only when the client did not explicitly specify them
            if not raw_input.get('severity') and ai_result.get('severity'):
                if ai_result['severity'] in IssueSeverity.values:
                    validated_data['severity'] = ai_result['severity']

            ai_priority = (ai_result.get('priority') or {}).get('priority')
            if not raw_input.get('priority') and ai_priority in IssuePriority.values:
                validated_data['priority'] = ai_priority

            ai_category = ai_result.get('category')
            if ai_category and ai_category != 'Unknown':
                if not validated_data.get('module'):
                    validated_data['module'] = ai_category
                if not validated_data.get('tags'):
                    validated_data['tags'] = ai_category

        instance = super().create(validated_data)
        instance._ai_triage = ai_result
        return instance

    def to_representation(self, instance):
        data = super().to_representation(instance)
        ai_result = getattr(instance, '_ai_triage', None)
        if ai_result is not None:
            data['ai_triage'] = ai_result
        return data


class IssueUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer for updating an existing issue.
    Enforces strict Workflow State Machine transitions.
    """
    class Meta:
        model = Issue
        fields = (
            'title', 'description', 'reproduction_steps',
            'issue_type', 'severity', 'priority', 'status',
            'module', 'tags', 'environment',
            'assignee', 'is_duplicate', 'duplicate_of'
        )

    def validate_title(self, value):
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Issue title cannot be empty or whitespace.")
        return cleaned

    def validate(self, attrs):
        assignee = attrs.get('assignee')
        # D-07: Assignee must be a member of the project
        if assignee and self.instance and self.instance.project:
            if not self.instance.project.members.filter(id=assignee.id).exists():
                raise serializers.ValidationError({"assignee": "Assignee must be a member of the project."})
        return attrs

    def validate_status(self, value):
        """Enforce strict Workflow State Machine transitions, blocking stage skips."""
        if self.instance and self.instance.status != value:
            try:
                validate_transition(self.instance.status, value)
            except DjangoValidationError as exc:
                raise serializers.ValidationError(exc.messages)
        return value


class IssueTransitionSerializer(serializers.Serializer):
    """Serializer for POST /api/v1/bugs/<id>/transition/."""
    status = serializers.ChoiceField(choices=IssueStatus.choices, required=True)

    def validate_status(self, value):
        issue = self.context['issue']
        try:
            validate_transition(issue.status, value)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(exc.messages)
        return value


class IssueAssignmentSerializer(serializers.Serializer):
    """
    Shared serializer for issue assignment and reassignment endpoints,
    validating active user existence and project membership.
    """
    assignee = serializers.IntegerField(required=False, allow_null=True)
    assignee_id = serializers.IntegerField(required=False, allow_null=True)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500, default='')

    def validate(self, attrs):
        issue = self.context['issue']
        require_existing_assignee = self.context.get('require_existing_assignee', False)
        allow_unassign = self.context.get('allow_unassign', True)

        if 'assignee' not in attrs and 'assignee_id' not in attrs:
            raise serializers.ValidationError({"assignee": "Provide an assignee user ID."})

        target_id = attrs['assignee'] if 'assignee' in attrs else attrs['assignee_id']

        if require_existing_assignee and issue.assignee_id is None:
            raise serializers.ValidationError(
                {"detail": "Issue is currently unassigned. Use /assign/ before reassigning."}
            )

        if target_id is None:
            if not allow_unassign:
                raise serializers.ValidationError({"assignee": "Target assignee cannot be null for reassignment."})
            attrs['target_user'] = None
            return attrs

        user = User.objects.filter(pk=target_id, is_active=True).first()
        if not user:
            raise serializers.ValidationError({"assignee": "Active user with this ID does not exist."})

        if not issue.project.members.filter(id=user.id).exists():
            raise serializers.ValidationError({"assignee": "Assignee must be a member of the project."})

        if require_existing_assignee and issue.assignee_id == user.id:
            raise serializers.ValidationError({"assignee": "Issue is already assigned to this user."})

        attrs['target_user'] = user
        return attrs


class IssueEscalationSerializer(serializers.Serializer):
    """
    Serializer for POST /api/v1/bugs/<id>/escalate/.
    Bumps priority/severity and optionally assigns to a project member or Project Lead.
    """
    priority = serializers.ChoiceField(choices=IssuePriority.choices, required=False)
    severity = serializers.ChoiceField(choices=IssueSeverity.choices, required=False)
    assignee = serializers.IntegerField(required=False, allow_null=False)
    assignee_id = serializers.IntegerField(required=False, allow_null=False)
    escalate_to_lead = serializers.BooleanField(required=False, default=False)
    reason = serializers.CharField(required=False, allow_blank=True, max_length=500, default='')

    def validate(self, attrs):
        issue = self.context['issue']

        # Validate optional escalation target user is a member of the project
        target_id = attrs.get('assignee') if 'assignee' in attrs else attrs.get('assignee_id')
        if target_id is not None:
            user = User.objects.filter(pk=target_id, is_active=True).first()
            if not user:
                raise serializers.ValidationError({"assignee": "Active user with this ID does not exist."})
            if not issue.project.members.filter(id=user.id).exists():
                raise serializers.ValidationError({"assignee": "Escalation assignee must be a member of the project."})
            attrs['target_user'] = user
        else:
            attrs['target_user'] = None

        # Compute next priority level if not explicitly provided
        requested_priority = attrs.get('priority')
        if requested_priority:
            current_idx = PRIORITY_LADDER.index(issue.priority) if issue.priority in PRIORITY_LADDER else 1
            next_idx = PRIORITY_LADDER.index(requested_priority)
            if next_idx < current_idx:
                raise serializers.ValidationError(
                    {"priority": f"Escalation cannot lower priority below current level ({issue.priority})."}
                )
            attrs['resolved_priority'] = requested_priority
        else:
            current_idx = PRIORITY_LADDER.index(issue.priority) if issue.priority in PRIORITY_LADDER else 1
            attrs['resolved_priority'] = PRIORITY_LADDER[min(current_idx + 1, len(PRIORITY_LADDER) - 1)]

        requested_severity = attrs.get('severity')
        if requested_severity:
            current_sev_idx = SEVERITY_LADDER.index(issue.severity) if issue.severity in SEVERITY_LADDER else 2
            next_sev_idx = SEVERITY_LADDER.index(requested_severity)
            if next_sev_idx < current_sev_idx:
                raise serializers.ValidationError(
                    {"severity": f"Escalation cannot lower severity below current level ({issue.severity})."}
                )

        return attrs

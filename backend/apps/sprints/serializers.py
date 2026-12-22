from rest_framework import serializers

from apps.collab.access import can_manage_project
from apps.collab.models import Project
from apps.issues.permissions import is_admin_or_manager

from .models import Epic, IssuePlan, Sprint, Story


def visible_projects(user):
    queryset = Project.objects.all()
    return queryset if is_admin_or_manager(user) else queryset.filter(members=user)


class ProjectScopedSerializer(serializers.ModelSerializer):
    def get_fields(self):
        fields = super().get_fields()
        if self.instance is not None:
            fields['project'].read_only = True
        else:
            fields['project'].queryset = visible_projects(self.context['request'].user)
        return fields


class SprintSerializer(ProjectScopedSerializer):
    can_manage = serializers.SerializerMethodField()

    class Meta:
        model = Sprint
        fields = (
            'id', 'project', 'name', 'goal', 'start_date', 'end_date', 'status',
            'created_at', 'started_at', 'completed_at', 'can_manage',
        )
        read_only_fields = ('status', 'created_at', 'started_at', 'completed_at')

    def get_can_manage(self, sprint):
        # The view annotates the user's project lead memberships when loading a list.
        if hasattr(sprint, 'can_manage'):
            return sprint.can_manage
        return can_manage_project(self.context['request'].user, sprint.project)

    def validate(self, attrs):
        start = attrs.get('start_date', getattr(self.instance, 'start_date', None))
        end = attrs.get('end_date', getattr(self.instance, 'end_date', None))
        if start and end and end < start:
            raise serializers.ValidationError({'end_date': 'End date must be on or after start date.'})
        return attrs


class EpicSerializer(ProjectScopedSerializer):
    class Meta:
        model = Epic
        fields = ('id', 'project', 'title', 'description')


class StorySerializer(serializers.ModelSerializer):
    project = serializers.IntegerField(source='epic.project_id', read_only=True)

    class Meta:
        model = Story
        fields = ('id', 'epic', 'project', 'title', 'description')

    def get_fields(self):
        fields = super().get_fields()
        if self.instance is not None:
            fields['epic'].read_only = True
        else:
            fields['epic'].queryset = Epic.objects.filter(
                project__in=visible_projects(self.context['request'].user),
            )
        return fields


class SprintCompleteSerializer(serializers.Serializer):
    target_sprint = serializers.IntegerField(min_value=1, required=False, allow_null=True)


class IssuePlanSerializer(serializers.ModelSerializer):
    class Meta:
        model = IssuePlan
        fields = ('issue', 'sprint', 'story', 'story_points')
        read_only_fields = ('issue',)
        extra_kwargs = {'story_points': {'max_value': 32767}}

    def get_fields(self):
        fields = super().get_fields()
        project = self.context['project']
        fields['sprint'].queryset = Sprint.objects.filter(project=project)
        fields['story'].queryset = Story.objects.filter(epic__project=project)
        return fields

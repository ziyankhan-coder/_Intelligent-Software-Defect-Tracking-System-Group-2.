import re

from rest_framework import serializers
from django.contrib.auth import get_user_model
from .models import Project, ProjectMembership, ProjectMembershipRole
from apps.issues.permissions import is_admin_or_manager
from apps.users.serializers import UserDetailSerializer

User = get_user_model()

class ProjectMembershipSerializer(serializers.ModelSerializer):
    user = UserDetailSerializer(read_only=True)
    user_id = serializers.PrimaryKeyRelatedField(
        queryset=User.objects.all(),
        source='user',
        write_only=True
    )
    role_display = serializers.CharField(source='get_role_display', read_only=True)

    class Meta:
        model = ProjectMembership
        fields = ('id', 'project', 'user', 'user_id', 'role', 'role_display', 'joined_at')
        read_only_fields = ('id', 'project', 'joined_at')


class ProjectSerializer(serializers.ModelSerializer):
    created_by_detail = UserDetailSerializer(source='created_by', read_only=True)
    memberships = ProjectMembershipSerializer(many=True, read_only=True)
    members_count = serializers.SerializerMethodField()
    issues_count = serializers.SerializerMethodField()
    can_manage_planning = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = (
            'id', 'name', 'key', 'description', 'created_by',
            'created_by_detail', 'memberships', 'members_count',
            'issues_count', 'can_manage_planning', 'created_at', 'updated_at'
        )
        read_only_fields = ('id', 'created_by', 'created_at', 'updated_at')

    def get_can_manage_planning(self, obj):
        request = self.context.get('request')
        if request is None:
            return False
        user = request.user
        return is_admin_or_manager(user) or any(
            member.user_id == user.pk and member.role == ProjectMembershipRole.LEAD
            for member in obj.memberships.all()
        )

    def validate_key(self, value):
        """Project keys are short uppercase prefixes such as BF or SEC2."""
        value = value.strip().upper()
        if not re.fullmatch(r'[A-Z][A-Z0-9]{1,9}', value):
            raise serializers.ValidationError(
                "Key must be 2-10 characters, start with a letter and contain only letters and digits."
            )
        return value

    def get_members_count(self, obj):
        # len() on .all() reuses the prefetched memberships (no extra query)
        return len(obj.memberships.all())

    def get_issues_count(self, obj):
        # The list/detail views annotate this value; fall back to a query otherwise
        annotated = getattr(obj, '_issues_count', None)
        if annotated is not None:
            return annotated
        return obj.issues.count()

    def create(self, validated_data):
        user = self.context['request'].user
        validated_data['created_by'] = user
        project = super().create(validated_data)
        # Automatically add creator as Project Lead
        ProjectMembership.objects.create(
            project=project,
            user=user,
            role=ProjectMembershipRole.LEAD
        )
        return project


class AssignMemberSerializer(serializers.Serializer):
    user_id = serializers.IntegerField(required=True)
    role = serializers.ChoiceField(choices=ProjectMembershipRole.choices, default=ProjectMembershipRole.DEVELOPER)

    def validate_user_id(self, value):
        if not User.objects.filter(id=value).exists():
            raise serializers.ValidationError("User with this ID does not exist.")
        return value

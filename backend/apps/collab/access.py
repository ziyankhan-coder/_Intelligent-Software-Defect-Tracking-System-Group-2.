"""Who may see / change what, shared by the Week 3-4 collab views."""

from django.shortcuts import get_object_or_404

from apps.issues.models import Issue
from apps.issues.permissions import get_project_membership_role, is_admin_or_manager
from apps.users.models import UserRole
from .models import ProjectMembershipRole


def visible_issues(user):
    """Issues the user may see: everything for Admins/Managers, otherwise member projects only."""
    queryset = Issue.objects.select_related('project')
    if is_admin_or_manager(user):
        return queryset
    return queryset.filter(project__members=user)


def get_visible_issue(user, pk):
    """404 (not 403) for issues in projects the user does not belong to, so existence is not leaked."""
    return get_object_or_404(visible_issues(user), pk=pk)


def can_contribute(user, project):
    """Comment, attach files: any project member except read-only observers (and Admins/Managers)."""
    if is_admin_or_manager(user):
        return True
    role = get_project_membership_role(user, project)
    return role is not None and role != ProjectMembershipRole.VIEWER


def can_triage(user, project):
    """Merge duplicates: Admins/Managers, project Leads, QA testers and Users who belong to the project."""
    if is_admin_or_manager(user):
        return True
    role = get_project_membership_role(user, project)
    if role is None or role == ProjectMembershipRole.VIEWER:
        return False
    return role == ProjectMembershipRole.LEAD or getattr(user, 'role', '') in (UserRole.QA, UserRole.USER)


def can_manage_project(user, project):
    """Releases: Admins/Managers and the project's Leads."""
    if is_admin_or_manager(user):
        return True
    return get_project_membership_role(user, project) == ProjectMembershipRole.LEAD

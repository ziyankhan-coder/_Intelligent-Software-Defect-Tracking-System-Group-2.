"""
Issue RBAC Permissions - Week 2 (Ziyan, Backend Lead)

Enforces Role-Based Access Control (RBAC) for issue viewing, creation,
modification, status closing, and deletion across platform roles
(ADMIN, MANAGER, DEVELOPER, QA) and project membership roles (LEAD, VIEWER).
"""

from rest_framework import permissions
from apps.collab.models import ProjectMembership, ProjectMembershipRole
from apps.users.models import UserRole
from .models import IssueStatus


def is_admin_or_manager(user):
    """Return True if user has global Admin/Manager privileges."""
    return bool(
        user
        and user.is_authenticated
        and (user.is_staff or user.is_superuser or getattr(user, 'role', '') in (UserRole.ADMIN, UserRole.MANAGER))
    )


def has_broad_issue_access(user):
    """QA testers and the general 'USER' role may work on any issue in their projects."""
    return getattr(user, 'role', '') in (UserRole.QA, UserRole.USER)


def get_project_membership_role(user, project):
    """Return the user's membership role in the project, or None if not a member."""
    if not (user and user.is_authenticated and project):
        return None
    return (
        ProjectMembership.objects
        .filter(project=project, user=user)
        .values_list('role', flat=True)
        .first()
    )


class IssueRBACPermission(permissions.BasePermission):
    """
    DRF object- and view-level RBAC permission for Issues:
    - Read (GET/HEAD/OPTIONS): Admins/Managers see all; project members see their project's issues.
    - Delete (DELETE): Admins and Managers only.
    - Modify (PUT/PATCH):
        * Admins & Managers: full modify access.
        * Project VIEWER (Observer): read-only (403 on write).
        * QA Testers / Project Leads: can modify project issues (verify, triage, close, reopen).
        * Developers: cannot set status=CLOSED (QA/Manager/Admin only); can modify issues
          they reported, are assigned to, or that are currently unassigned.
    """

    message = "You do not have permission to perform this action on this issue."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated)

    def has_object_permission(self, request, view, obj):
        user = request.user

        # Admins, Managers, and Django staff have full access
        if is_admin_or_manager(user):
            return True

        membership_role = get_project_membership_role(user, obj.project)
        if membership_role is None:
            return False

        # Safe (read-only) methods allowed for any project member
        if request.method in permissions.SAFE_METHODS:
            return True

        # Only Admins and Managers can delete issues
        if request.method == 'DELETE':
            self.message = "Only Managers and Admins can delete issues."
            return False

        # Observers (VIEWER) cannot modify issues
        if membership_role == ProjectMembershipRole.VIEWER:
            self.message = "Project observers (VIEWER) have read-only access."
            return False

        # Developers cannot close issues directly (must be verified by QA or Manager/Admin)
        new_status = request.data.get('status') if hasattr(request, 'data') else None
        if new_status == IssueStatus.CLOSED and getattr(user, 'role', '') == UserRole.DEVELOPER:
            self.message = "Developers cannot close issues. Only QA Testers, Managers, or Admins can close issues."
            return False

        # QA Testers, Users and Project Leads can update any issue in their project
        if has_broad_issue_access(user) or membership_role == ProjectMembershipRole.LEAD:
            return True

        # Developers can modify issues they reported, are assigned to, or unassigned issues
        if obj.reporter_id == user.id or obj.assignee_id == user.id or obj.assignee_id is None:
            return True

        self.message = "Developers can only modify issues assigned to them, reported by them, or unassigned."
        return False

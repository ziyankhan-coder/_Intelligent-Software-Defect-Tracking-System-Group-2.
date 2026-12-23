"""
Issue Workflow State Machine - Week 3 (Ziyan, Backend Lead)

Enforces the strict BugFlow lifecycle pipeline:
    OPEN -> TRIAGED -> IN_PROGRESS -> CODE_REVIEW -> QA_TESTING -> CLOSED
with controlled rollbacks and reopening:
    CLOSED -> REOPENED -> (TRIAGED | IN_PROGRESS)
Blocks invalid stage skips at both model and API serializer layers.
"""

from django.core.exceptions import ValidationError
from .models import IssueStatus

# Canonical pipeline order (used for documentation, metadata, and progression checks)
WORKFLOW_STAGES = (
    IssueStatus.OPEN,
    IssueStatus.TRIAGED,
    IssueStatus.IN_PROGRESS,
    IssueStatus.CODE_REVIEW,
    IssueStatus.QA_TESTING,
    IssueStatus.CLOSED,
)

# Strict state transition table: current_status -> allowed next statuses
ALLOWED_TRANSITIONS = {
    IssueStatus.OPEN: (
        IssueStatus.TRIAGED,
    ),
    IssueStatus.TRIAGED: (
        IssueStatus.IN_PROGRESS,
        IssueStatus.OPEN,
    ),
    IssueStatus.IN_PROGRESS: (
        IssueStatus.CODE_REVIEW,
        IssueStatus.TRIAGED,
    ),
    IssueStatus.CODE_REVIEW: (
        IssueStatus.QA_TESTING,
        IssueStatus.IN_PROGRESS,
    ),
    IssueStatus.QA_TESTING: (
        IssueStatus.CLOSED,
        IssueStatus.REOPENED,
        IssueStatus.IN_PROGRESS,
    ),
    IssueStatus.CLOSED: (
        IssueStatus.REOPENED,
    ),
    IssueStatus.REOPENED: (
        IssueStatus.TRIAGED,
        IssueStatus.IN_PROGRESS,
    ),
}


def get_allowed_transitions(current_status):
    """Return a tuple of valid next statuses from current_status."""
    return ALLOWED_TRANSITIONS.get(current_status, ())


def is_valid_transition(old_status, new_status):
    """Return True if moving from old_status to new_status is allowed (or a no-op)."""
    if old_status == new_status:
        return True
    return new_status in get_allowed_transitions(old_status)


def validate_transition(old_status, new_status):
    """
    Validate a workflow status change; raise Django ValidationError on invalid stage skips.
    """
    if new_status not in IssueStatus.values:
        raise ValidationError(f"Unknown status '{new_status}'.")
    if old_status == new_status:
        return new_status
    allowed = get_allowed_transitions(old_status)
    if new_status not in allowed:
        allowed_str = ', '.join(allowed) if allowed else 'None'
        raise ValidationError(
            f"Invalid status transition from {old_status} to {new_status}. "
            f"Allowed next stages: {allowed_str}."
        )
    return new_status

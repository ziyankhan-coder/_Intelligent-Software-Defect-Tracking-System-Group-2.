"""Fixtures for the Milestone 2 collab tests (comments, attachments, audit, merge, notifications, releases)."""

import pytest
from django.contrib.auth import get_user_model

from apps.collab.models import ProjectMembership

User = get_user_model()
PASSWORD = 'Str0ng!Pass#2026'


@pytest.fixture(autouse=True)
def isolated_media(settings, tmp_path):
    """Uploaded files go to a throw-away folder, never the real media directory."""
    settings.MEDIA_ROOT = str(tmp_path / 'media')


def _member(project, username, role, membership_role):
    user = User.objects.create_user(username=username, email=f'{username}@bugflow.test', password=PASSWORD, role=role)
    ProjectMembership.objects.create(project=project, user=user, role=membership_role)
    return user


@pytest.fixture
def viewer(db, project):
    """A developer who is only an Observer (VIEWER) in project Alpha: read-only."""
    return _member(project, 'viewer', 'DEVELOPER', 'VIEWER')


@pytest.fixture
def lead(db, project):
    """A developer who is the Project Lead (not a global Manager) in project Alpha."""
    return _member(project, 'lead', 'DEVELOPER', 'LEAD')


@pytest.fixture
def issue(project, make_issue, dev):
    """An issue in Alpha, reported by qa, assigned to dev."""
    return make_issue(project, title='Checkout crashes', assignee=dev)

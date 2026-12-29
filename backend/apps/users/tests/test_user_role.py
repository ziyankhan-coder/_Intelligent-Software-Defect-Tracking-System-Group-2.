"""
The general 'USER' role - tests USR-xx.
A USER works like the other roles inside projects they belong to (create, edit,
close, comment, assign to developers) but still needs project membership.
"""

import pytest

from apps.collab.models import ProjectMembership, ProjectMembershipRole
from apps.issues.models import Issue
from conftest import make_user

BUGS = '/api/v1/bugs/'
REGISTER = '/api/v1/auth/register/'


def payload(**extra):
    data = {
        'username': 'newuser', 'email': 'newuser@bugflow.test',
        'password': 'Str0ng!Pass#2026', 'password_confirm': 'Str0ng!Pass#2026',
    }
    data.update(extra)
    return data


@pytest.fixture
def plain_user(db, project):
    user = make_user('plain', 'USER')
    ProjectMembership.objects.create(project=project, user=user, role=ProjectMembershipRole.DEVELOPER)
    return user


class TestRegistrationAndRole:
    def test_USR_01_user_role_can_be_chosen_at_registration(self, client, db):
        assert client.post(REGISTER, payload(role='USER'), format='json').status_code == 201
        from apps.users.models import CustomUser
        assert CustomUser.objects.get(username='newuser').role == 'USER'

    def test_USR_02_privileged_roles_still_ignored(self, client, db):
        from apps.users.models import CustomUser
        for role in ('ADMIN', 'MANAGER', 'QA'):
            client.post(REGISTER, payload(username=f'u{role}', email=f'{role}@x.test', role=role), format='json')
            assert CustomUser.objects.get(username=f'u{role}').role == 'DEVELOPER'

    def test_USR_03_default_is_still_developer(self, client, db):
        from apps.users.models import CustomUser
        client.post(REGISTER, payload(), format='json')
        assert CustomUser.objects.get(username='newuser').role == 'DEVELOPER'

    def test_USR_04_admin_can_set_user_role(self, auth, admin, dev):
        response = auth(admin).patch(f'/api/v1/auth/users/{dev.pk}/role/', {'role': 'USER'}, format='json')
        assert response.status_code == 200 and response.json()['role'] == 'USER'

    def test_USR_05_login_returns_user_role(self, client, plain_user, password):
        body = client.post('/api/v1/auth/login/', {'username': 'plain', 'password': password}, format='json').json()
        assert body['user']['role'] == 'USER' and body['user']['role_display'] == 'User'


class TestUserCapabilities:
    def test_USR_10_can_create_issue(self, auth, plain_user, project):
        response = auth(plain_user).post(BUGS, {'title': 'From a user', 'project': project.pk}, format='json')
        assert response.status_code == 201

    def test_USR_11_can_edit_issue_reported_by_someone_else(self, auth, plain_user, dev, project, make_issue):
        issue = make_issue(project, reporter=dev, assignee=dev)
        response = auth(plain_user).patch(f'{BUGS}{issue.pk}/', {'title': 'Edited by user'}, format='json')
        assert response.status_code == 200

    def test_USR_12_can_assign_to_developer(self, auth, plain_user, dev, project, make_issue):
        issue = make_issue(project, assignee=None)
        response = auth(plain_user).post(f'{BUGS}{issue.pk}/assign/', {'assignee': dev.pk}, format='json')
        assert response.status_code == 200
        issue.refresh_from_db()
        assert issue.assignee_id == dev.pk

    def test_USR_13_can_reassign_issue_owned_by_another_developer(self, auth, plain_user, dev, qa, project, make_issue):
        issue = make_issue(project, assignee=qa)
        response = auth(plain_user).post(f'{BUGS}{issue.pk}/reassign/', {'assignee': dev.pk}, format='json')
        assert response.status_code == 200

    def test_USR_14_cannot_assign_to_non_member(self, auth, plain_user, dev2, project, make_issue):
        issue = make_issue(project)
        response = auth(plain_user).post(f'{BUGS}{issue.pk}/assign/', {'assignee': dev2.pk}, format='json')
        assert response.status_code == 400

    def test_USR_15_can_close_after_qa_testing(self, auth, plain_user, project, make_issue):
        issue = make_issue(project, status='QA_TESTING')
        assert auth(plain_user).patch(f'{BUGS}{issue.pk}/', {'status': 'CLOSED'}, format='json').status_code == 200

    def test_USR_16_cannot_delete(self, auth, plain_user, project, make_issue):
        issue = make_issue(project)
        assert auth(plain_user).delete(f'{BUGS}{issue.pk}/').status_code == 403

    def test_USR_17_can_comment(self, auth, plain_user, project, make_issue):
        issue = make_issue(project)
        response = auth(plain_user).post(f'{BUGS}{issue.pk}/comments/', {'body': 'Looks reproducible'}, format='json')
        assert response.status_code == 201

    def test_USR_18_can_read_analytics_and_summary(self, auth, plain_user):
        assert auth(plain_user).get(f'{BUGS}summary/').status_code == 200


class TestUserBoundaries:
    def test_USR_20_no_access_outside_own_projects(self, auth, plain_user, other_project, make_issue):
        issue = make_issue(other_project)
        assert auth(plain_user).get(f'{BUGS}{issue.pk}/').status_code == 404
        assert auth(plain_user).post(f'{BUGS}{issue.pk}/assign/', {'assignee': None}, format='json').status_code == 404

    def test_USR_21_viewer_membership_stays_read_only(self, auth, plain_user, project, make_issue):
        ProjectMembership.objects.filter(user=plain_user, project=project).update(role=ProjectMembershipRole.VIEWER)
        issue = make_issue(project)
        assert auth(plain_user).patch(f'{BUGS}{issue.pk}/', {'title': 'x'}, format='json').status_code == 403
        assert Issue.objects.get(pk=issue.pk).title == 'Sample bug'

    def test_USR_22_cannot_change_own_role(self, auth, plain_user):
        response = auth(plain_user).patch(f'/api/v1/auth/users/{plain_user.pk}/role/', {'role': 'ADMIN'}, format='json')
        assert response.status_code in (403, 404)

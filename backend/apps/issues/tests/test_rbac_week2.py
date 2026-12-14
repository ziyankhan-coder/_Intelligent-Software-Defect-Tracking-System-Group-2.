"""
Week 2 RBAC & Issue CRUD Tests (Ziyan, Backend Lead)

Covers:
- Issue filters (priority, issue_type/type, reporter) & whitespace title validation
- Full detail payload returned on PATCH /api/v1/bugs/<id>/
- Role-Based Access Control across ADMIN, MANAGER, DEVELOPER, QA, and project VIEWER
- Dashboard summary counts (including unassigned and by_priority)
- Admin-only user role management endpoint PATCH /api/v1/auth/users/<id>/role/
"""

import pytest
from django.contrib.auth import get_user_model
from apps.collab.models import ProjectMembership, ProjectMembershipRole

User = get_user_model()
BUGS = '/api/v1/bugs/'
USERS = '/api/v1/auth/users/'


def make_extra_user(username, role='DEVELOPER'):
    return User.objects.create_user(
        username=username,
        email=f'{username}@bugflow.test',
        password='Str0ng!Pass#2026',
        role=role,
    )


class TestWeek2IssueCRUDAndFilters:
    def test_whitespace_title_rejected_on_create_and_update(self, auth, qa, project, make_issue):
        create_resp = auth(qa).post(
            BUGS, {'title': '   ', 'project': project.pk}, format='json'
        )
        assert create_resp.status_code == 400

        issue = make_issue(project, title='Valid title')
        patch_resp = auth(qa).patch(
            f'{BUGS}{issue.pk}/', {'title': '   '}, format='json'
        )
        assert patch_resp.status_code == 400

    def test_patch_returns_enriched_issue_detail(self, auth, qa, project, make_issue):
        issue = make_issue(project, status='QA_TESTING')
        resp = auth(qa).patch(f'{BUGS}{issue.pk}/', {'status': 'CLOSED'}, format='json')
        assert resp.status_code == 200
        body = resp.json()
        assert body['id'] == issue.pk
        assert body['status'] == 'CLOSED'
        assert body['status_display'] == 'Closed'
        assert body['project_key'] == 'ALP'
        assert body['resolved_at'] is not None

    def test_additional_filters_priority_type_and_reporter(self, auth, manager, project, qa, dev, make_issue):
        make_issue(project, title='Urgent feat', priority='URGENT', issue_type='FEATURE', reporter=dev)
        make_issue(project, title='Low bug', priority='LOW', issue_type='BUG', reporter=qa)

        r_prio = auth(manager).get(BUGS, {'priority': 'URGENT'}).json()
        assert [item['title'] for item in r_prio['results']] == ['Urgent feat']

        r_type = auth(manager).get(BUGS, {'issue_type': 'FEATURE'}).json()
        assert [item['title'] for item in r_type['results']] == ['Urgent feat']

        r_reporter = auth(manager).get(BUGS, {'reporter': dev.pk}).json()
        assert [item['title'] for item in r_reporter['results']] == ['Urgent feat']

    def test_summary_includes_priority_and_unassigned_counts(self, auth, manager, project, dev, make_issue):
        make_issue(project, priority='URGENT', assignee=None)
        make_issue(project, priority='LOW', assignee=dev, status='IN_PROGRESS')
        body = auth(manager).get(f'{BUGS}summary/').json()
        assert body['total'] == 2
        assert body['unassigned'] == 1
        assert body['by_priority']['urgent'] == 1
        assert body['by_priority']['low'] == 1


class TestWeek2IssueRBAC:
    def test_viewer_has_read_only_access_to_project_issues(self, auth, project, make_issue):
        viewer = make_extra_user('observer', role='DEVELOPER')
        ProjectMembership.objects.create(
            project=project, user=viewer, role=ProjectMembershipRole.VIEWER
        )
        issue = make_issue(project, title='Observed bug')

        # Can read list and detail
        assert auth(viewer).get(BUGS).status_code == 200
        assert auth(viewer).get(f'{BUGS}{issue.pk}/').status_code == 200

        # Cannot create, update, or delete
        assert auth(viewer).post(BUGS, {'title': 'New', 'project': project.pk}, format='json').status_code == 403
        assert auth(viewer).patch(f'{BUGS}{issue.pk}/', {'title': 'Edited'}, format='json').status_code == 403
        assert auth(viewer).delete(f'{BUGS}{issue.pk}/').status_code == 403

    def test_developer_can_modify_assigned_or_reported_but_not_peer_assigned(self, auth, project, dev, make_issue):
        peer_dev = make_extra_user('peer_dev', role='DEVELOPER')
        ProjectMembership.objects.create(
            project=project, user=peer_dev, role=ProjectMembershipRole.DEVELOPER
        )

        own_assigned = make_issue(project, title='Mine', status='TRIAGED', assignee=dev)
        peer_assigned = make_issue(project, title='Peers', status='TRIAGED', assignee=peer_dev)

        assert auth(dev).patch(
            f'{BUGS}{own_assigned.pk}/', {'status': 'IN_PROGRESS'}, format='json'
        ).status_code == 200

        assert auth(dev).patch(
            f'{BUGS}{peer_assigned.pk}/', {'status': 'IN_PROGRESS'}, format='json'
        ).status_code == 403

    def test_developer_cannot_close_even_own_assigned_issue(self, auth, project, dev, make_issue):
        issue = make_issue(project, status='QA_TESTING', assignee=dev)
        resp = auth(dev).patch(f'{BUGS}{issue.pk}/', {'status': 'CLOSED'}, format='json')
        assert resp.status_code == 403

    def test_qa_can_verify_and_close_project_issue_but_cannot_delete(self, auth, project, qa, dev, make_issue):
        issue = make_issue(project, status='QA_TESTING', assignee=dev)
        close_resp = auth(qa).patch(f'{BUGS}{issue.pk}/', {'status': 'CLOSED'}, format='json')
        assert close_resp.status_code == 200
        assert close_resp.json()['status'] == 'CLOSED'
        assert auth(qa).delete(f'{BUGS}{issue.pk}/').status_code == 403

    def test_admin_and_manager_can_modify_and_delete_any_issue(self, auth, admin, manager, other_project, make_issue):
        issue1 = make_issue(other_project, status='QA_TESTING')
        issue2 = make_issue(other_project, status='QA_TESTING')

        assert auth(manager).patch(f'{BUGS}{issue1.pk}/', {'status': 'CLOSED'}, format='json').status_code == 200
        assert auth(admin).delete(f'{BUGS}{issue2.pk}/').status_code == 204


class TestWeek2UserRoleRBAC:
    def test_admin_can_update_user_role(self, auth, admin, dev):
        resp = auth(admin).patch(f'{USERS}{dev.pk}/role/', {'role': 'MANAGER'}, format='json')
        assert resp.status_code == 200
        assert resp.json()['role'] == 'MANAGER'
        dev.refresh_from_db()
        assert dev.role == 'MANAGER'

    def test_non_admin_cannot_update_user_role(self, auth, client, manager, dev, qa):
        assert client.patch(f'{USERS}{dev.pk}/role/', {'role': 'ADMIN'}, format='json').status_code == 401
        assert auth(manager).patch(f'{USERS}{dev.pk}/role/', {'role': 'ADMIN'}, format='json').status_code == 403
        assert auth(dev).patch(f'{USERS}{dev.pk}/role/', {'role': 'ADMIN'}, format='json').status_code == 403
        assert auth(qa).patch(f'{USERS}{dev.pk}/role/', {'role': 'ADMIN'}, format='json').status_code == 403

    def test_invalid_role_rejected(self, auth, admin, dev):
        resp = auth(admin).patch(f'{USERS}{dev.pk}/role/', {'role': 'SUPERUSER'}, format='json')
        assert resp.status_code == 400

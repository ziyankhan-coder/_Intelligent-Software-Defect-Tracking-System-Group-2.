"""
Week 3 Tests (Ziyan, Backend Lead)

Covers:
1. Strict Workflow State Machine (OPEN -> TRIAGED -> IN_PROGRESS -> CODE_REVIEW -> QA_TESTING -> CLOSED -> REOPENED)
   at both API (PATCH & /transition/) and Django model layers.
2. Issue Assignment (/assign/), Reassignment (/reassign/), and Escalation (/escalate/)
   with project membership validation, RBAC, audit logging, and notifications.
3. AI Auto-Classification hook inside Issue creation save pipeline.
"""

import pytest
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError

from apps.collab.models import AuditLog, Notification, ProjectMembership, ProjectMembershipRole
from apps.issues.models import Issue, IssuePriority, IssueSeverity, IssueStatus

User = get_user_model()
BUGS = '/api/v1/bugs/'


def make_extra_user(username, role='DEVELOPER'):
    return User.objects.create_user(
        username=username,
        email=f'{username}@bugflow.test',
        password='Str0ng!Pass#2026',
        role=role,
    )


class TestWorkflowStateMachine:
    def test_full_happy_path_via_transition_and_patch(self, auth, manager, dev, qa, project, make_issue):
        issue = make_issue(project, assignee=dev)
        assert auth(qa).get(f'{BUGS}{issue.pk}/').json()['allowed_transitions'] == ['TRIAGED']

        # OPEN -> TRIAGED (QA/Manager)
        r1 = auth(qa).post(f'{BUGS}{issue.pk}/transition/', {'status': 'TRIAGED'}, format='json')
        assert r1.status_code == 200
        assert r1.json()['status'] == 'TRIAGED'
        assert r1.json()['issue']['allowed_transitions'] == ['IN_PROGRESS', 'OPEN']

        # TRIAGED -> IN_PROGRESS (assigned dev)
        r2 = auth(dev).post(f'{BUGS}{issue.pk}/transition/', {'status': 'IN_PROGRESS'}, format='json')
        assert r2.status_code == 200 and r2.json()['status'] == 'IN_PROGRESS'

        # IN_PROGRESS -> CODE_REVIEW (assigned dev)
        r3 = auth(dev).patch(f'{BUGS}{issue.pk}/', {'status': 'CODE_REVIEW'}, format='json')
        assert r3.status_code == 200 and r3.json()['status'] == 'CODE_REVIEW'

        # CODE_REVIEW -> QA_TESTING (assigned dev)
        r4 = auth(dev).post(f'{BUGS}{issue.pk}/transition/', {'status': 'QA_TESTING'}, format='json')
        assert r4.status_code == 200 and r4.json()['status'] == 'QA_TESTING'

        # QA_TESTING -> CLOSED (QA only, not dev)
        r5_dev = auth(dev).post(f'{BUGS}{issue.pk}/transition/', {'status': 'CLOSED'}, format='json')
        assert r5_dev.status_code == 403

        r5_qa = auth(qa).post(f'{BUGS}{issue.pk}/transition/', {'status': 'CLOSED'}, format='json')
        assert r5_qa.status_code == 200
        assert r5_qa.json()['issue']['resolved_at'] is not None

        # CLOSED -> REOPENED -> TRIAGED
        r6 = auth(qa).post(f'{BUGS}{issue.pk}/transition/', {'status': 'REOPENED'}, format='json')
        assert r6.status_code == 200
        assert r6.json()['issue']['resolved_at'] is None

        r7 = auth(manager).post(f'{BUGS}{issue.pk}/transition/', {'status': 'TRIAGED'}, format='json')
        assert r7.status_code == 200 and r7.json()['status'] == 'TRIAGED'

    @pytest.mark.parametrize('start_status,invalid_target', [
        ('OPEN', 'IN_PROGRESS'),
        ('OPEN', 'CODE_REVIEW'),
        ('OPEN', 'QA_TESTING'),
        ('OPEN', 'CLOSED'),
        ('OPEN', 'REOPENED'),
        ('TRIAGED', 'CODE_REVIEW'),
        ('TRIAGED', 'QA_TESTING'),
        ('TRIAGED', 'CLOSED'),
        ('IN_PROGRESS', 'QA_TESTING'),
        ('IN_PROGRESS', 'CLOSED'),
        ('CODE_REVIEW', 'CLOSED'),
        ('CODE_REVIEW', 'OPEN'),
        ('CLOSED', 'IN_PROGRESS'),
        ('CLOSED', 'OPEN'),
        ('REOPENED', 'CODE_REVIEW'),
        ('REOPENED', 'CLOSED'),
    ])
    def test_invalid_stage_skips_are_blocked(self, auth, manager, project, make_issue, start_status, invalid_target):
        issue = make_issue(project, status=start_status)

        patch_resp = auth(manager).patch(f'{BUGS}{issue.pk}/', {'status': invalid_target}, format='json')
        assert patch_resp.status_code == 400

        trans_resp = auth(manager).post(f'{BUGS}{issue.pk}/transition/', {'status': invalid_target}, format='json')
        assert trans_resp.status_code == 400

        issue.refresh_from_db()
        assert issue.status == start_status

    def test_model_save_and_clean_enforce_state_machine(self, project, make_issue):
        issue = make_issue(project, status=IssueStatus.OPEN)
        issue.status = IssueStatus.QA_TESTING
        with pytest.raises(ValidationError):
            issue.full_clean()
        with pytest.raises(ValidationError):
            issue.save()

        issue.refresh_from_db()
        issue.transition_to(IssueStatus.TRIAGED)
        assert issue.status == IssueStatus.TRIAGED


class TestAssignmentReassignmentAndEscalation:
    def test_assign_and_reassign_validate_membership_and_audit(self, auth, manager, qa, dev, dev2, project, make_issue):
        peer_dev = make_extra_user('peer_alpha', role='DEVELOPER')
        ProjectMembership.objects.create(
            project=project, user=peer_dev, role=ProjectMembershipRole.DEVELOPER
        )
        issue = make_issue(project)

        # Cannot reassign before initial assignment
        early_reassign = auth(manager).post(
            f'{BUGS}{issue.pk}/reassign/', {'assignee': dev.pk}, format='json'
        )
        assert early_reassign.status_code == 400

        # Cannot assign non-member (dev2 belongs to other_project only)
        bad_assign = auth(manager).post(
            f'{BUGS}{issue.pk}/assign/', {'assignee': dev2.pk}, format='json'
        )
        assert bad_assign.status_code == 400

        # Valid assign to project member dev
        assign_resp = auth(qa).post(
            f'{BUGS}{issue.pk}/assign/', {'assignee': dev.pk, 'reason': 'Backend module owner'}, format='json'
        )
        assert assign_resp.status_code == 200
        assert assign_resp.json()['assignee'] == dev.pk
        assert assign_resp.json()['assignee_username'] == dev.username

        # Cannot reassign to the same user
        same_reassign = auth(manager).post(
            f'{BUGS}{issue.pk}/reassign/', {'assignee': dev.pk}, format='json'
        )
        assert same_reassign.status_code == 400

        # Cannot reassign to non-member dev2
        bad_reassign = auth(manager).post(
            f'{BUGS}{issue.pk}/reassign/', {'assignee': dev2.pk}, format='json'
        )
        assert bad_reassign.status_code == 400

        # Valid reassign to peer_alpha
        reassign_resp = auth(manager).post(
            f'{BUGS}{issue.pk}/reassign/',
            {'assignee': peer_dev.pk, 'reason': 'Load balancing'},
            format='json',
        )
        assert reassign_resp.status_code == 200
        body = reassign_resp.json()
        assert body['previous_assignee'] == dev.pk
        assert body['assignee'] == peer_dev.pk

        # Audit logs recorded both assignee changes
        assignee_logs = list(
            AuditLog.objects.filter(issue=issue, field='assignee').order_by('id').values_list('old_value', 'new_value')
        )
        assert assignee_logs == [('', 'dev'), ('dev', 'peer_alpha')]

    def test_viewer_blocked_and_outsider_404_on_actions(self, auth, project, dev, dev2, make_issue):
        viewer = make_extra_user('viewer_w3', role='DEVELOPER')
        ProjectMembership.objects.create(
            project=project, user=viewer, role=ProjectMembershipRole.VIEWER
        )
        issue = make_issue(project)

        for endpoint, payload in [
            ('assign', {'assignee': dev.pk}),
            ('reassign', {'assignee': dev.pk}),
            ('escalate', {'reason': 'Urgent'}),
            ('transition', {'status': 'TRIAGED'}),
        ]:
            assert auth(viewer).post(f'{BUGS}{issue.pk}/{endpoint}/', payload, format='json').status_code == 403
            assert auth(dev2).post(f'{BUGS}{issue.pk}/{endpoint}/', payload, format='json').status_code == 404

    def test_escalate_bumps_priority_routes_to_lead_and_notifies(self, auth, manager, dev, dev2, project, make_issue):
        issue = make_issue(project, priority=IssuePriority.LOW, severity=IssueSeverity.MEDIUM)

        # Cannot lower priority during escalation
        low_resp = auth(dev).post(
            f'{BUGS}{issue.pk}/escalate/', {'priority': 'LOW'}, format='json'
        )
        # LOW -> LOW is equal (allowed), wait: let's test HIGH then trying to drop to LOW
        resp1 = auth(dev).post(
            f'{BUGS}{issue.pk}/escalate/',
            {'escalate_to_lead': True, 'reason': 'Blocking checkout release'},
            format='json',
        )
        assert resp1.status_code == 200
        data = resp1.json()
        assert data['escalation']['previous_priority'] == 'LOW'
        assert data['escalation']['new_priority'] == 'MEDIUM'
        assert data['escalation']['new_assignee'] == manager.pk  # Project LEAD

        # Escalating with non-member assignee is rejected
        bad_assignee = auth(dev).post(
            f'{BUGS}{issue.pk}/escalate/', {'assignee': dev2.pk}, format='json'
        )
        assert bad_assignee.status_code == 400

        # Cannot downgrade priority from MEDIUM to LOW via escalate
        downgrade = auth(dev).post(
            f'{BUGS}{issue.pk}/escalate/', {'priority': 'LOW'}, format='json'
        )
        assert downgrade.status_code == 400

        # Escalate explicitly to URGENT + CRITICAL
        resp2 = auth(dev).post(
            f'{BUGS}{issue.pk}/escalate/',
            {'priority': 'URGENT', 'severity': 'CRITICAL', 'reason': 'Production outage'},
            format='json',
        )
        assert resp2.status_code == 200
        issue.refresh_from_db()
        assert issue.priority == IssuePriority.URGENT
        assert issue.severity == IssueSeverity.CRITICAL
        assert Notification.objects.filter(recipient=manager, issue=issue).exists()


class TestAiAutoClassificationHook:
    def test_issue_creation_auto_classifies_when_fields_omitted(self, auth, qa, project):
        resp = auth(qa).post(
            BUGS,
            {
                'title': 'Database corruption on save',
                'description': 'PostgreSQL table experiences data loss during update.',
                'project': project.pk,
            },
            format='json',
        )
        assert resp.status_code == 201
        body = resp.json()
        assert 'ai_triage' in body
        assert body['ai_triage']['category'] == 'DB'
        assert body['severity'] == 'CRITICAL'
        assert body['module'] == 'DB'
        assert 'DB' in body['tags']

    def test_issue_creation_respects_explicit_severity_and_module(self, auth, qa, project):
        resp = auth(qa).post(
            BUGS,
            {
                'title': 'Database corruption on save',
                'description': 'PostgreSQL table experiences data loss.',
                'severity': 'LOW',
                'priority': 'LOW',
                'module': 'Storage',
                'project': project.pk,
            },
            format='json',
        )
        assert resp.status_code == 201
        body = resp.json()
        assert body['severity'] == 'LOW'
        assert body['priority'] == 'LOW'
        assert body['module'] == 'Storage'
        assert body['ai_triage']['severity'] == 'CRITICAL'

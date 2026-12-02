"""
Milestone 2 QA - automatic audit trail (AUD-xx) and duplicate merging (MRG-xx).
"""

import pytest
from django.contrib.auth import get_user_model
from django.urls import reverse

from apps.collab.models import AuditLog, Notification
from apps.issues.models import Issue

User = get_user_model()
BUGS = '/api/v1/bugs/'


def history_url(issue):
    return f'{BUGS}{issue.pk}/history/'


def merge_url(issue):
    return f'{BUGS}{issue.pk}/merge/'


def rows(issue, **filters):
    return AuditLog.objects.filter(issue=issue, **filters)


# ---------------------------------------------------------------- audit trail
class TestAuditTrail:
    def test_AUD_01_creating_an_issue_is_logged_with_the_actor(self, auth, qa, project):
        response = auth(qa).post(BUGS, {'title': 'New bug', 'project': project.pk}, format='json')
        entry = AuditLog.objects.get(issue_id=response.json()['id'], action='CREATED')
        assert entry.actor == qa and entry.actor_name == 'qa' and entry.new_value == 'New bug'
        assert entry.issue_ref == f"ALP-{response.json()['id']}"

    def test_AUD_02_status_change_records_actor_old_and_new_value(self, auth, manager, issue):
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'status': 'TRIAGED'}, format='json')
        entry = rows(issue, field='status').get()
        assert (entry.actor, entry.old_value, entry.new_value, entry.action) == (manager, 'OPEN', 'TRIAGED', 'UPDATED')

    def test_AUD_03_each_changed_field_gets_its_own_row(self, auth, manager, issue):
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'severity': 'CRITICAL', 'priority': 'URGENT', 'module': 'Checkout'}, format='json')
        assert set(rows(issue, action='UPDATED').values_list('field', flat=True)) == {'severity', 'priority', 'module'}

    def test_AUD_04_saving_without_changes_logs_nothing(self, auth, manager, issue):
        before = rows(issue).count()
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'severity': issue.severity}, format='json')
        assert rows(issue).count() == before

    def test_AUD_05_assignee_is_logged_by_username(self, auth, manager, issue, dev, qa):
        issue_assigned = Issue.objects.get(pk=issue.pk)
        assert issue_assigned.assignee == dev
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'assignee': qa.pk}, format='json')
        entry = rows(issue, field='assignee').get()
        assert (entry.old_value, entry.new_value) == ('dev', 'qa')

    def test_AUD_06_unassigning_is_logged_with_empty_new_value(self, auth, manager, issue):
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'assignee': None}, format='json')
        entry = rows(issue, field='assignee').get()
        assert (entry.old_value, entry.new_value) == ('dev', '')

    def test_AUD_07_server_set_resolved_at_is_logged_when_closing(self, auth, manager, project, make_issue):
        issue = make_issue(project, status='QA_TESTING')
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'status': 'CLOSED'}, format='json')
        assert rows(issue, field='status').get().new_value == 'CLOSED'
        entry = rows(issue, field='resolved_at').get()
        assert entry.old_value == '' and entry.new_value != '' and entry.actor == manager

    def test_AUD_08_changes_outside_a_request_are_logged_as_system(self, issue):
        issue.severity = 'LOW'
        issue.save()
        entry = rows(issue, field='severity').get()
        assert entry.actor is None and entry.actor_name == 'system'

    def test_AUD_09_actor_does_not_leak_into_later_changes(self, auth, manager, issue):
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'severity': 'HIGH'}, format='json')
        issue.refresh_from_db()
        issue.priority = 'URGENT'
        issue.save()
        assert rows(issue, field='priority').get().actor_name == 'system'

    def test_AUD_10_entries_cannot_be_modified(self, issue):
        entry = rows(issue).first()
        entry.field = 'tampered'
        with pytest.raises(PermissionError):
            entry.save()

    def test_AUD_11_history_survives_deleting_the_issue(self, auth, manager, issue):
        ref = f'ALP-{issue.pk}'
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'severity': 'HIGH'}, format='json')
        assert auth(manager).delete(f'{BUGS}{issue.pk}/').status_code == 204
        kept = AuditLog.objects.filter(issue_ref=ref)
        assert kept.exists() and all(entry.issue_id is None for entry in kept)

    def test_AUD_12_history_endpoint_newest_first_with_actor_details(self, auth, manager, qa, issue):
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'status': 'TRIAGED'}, format='json')
        auth(qa).patch(f'{BUGS}{issue.pk}/', {'severity': 'HIGH'}, format='json')
        body = auth(qa).get(history_url(issue)).json()
        assert body['results'][0]['field'] == 'severity' and body['results'][0]['actor_detail']['username'] == 'qa'
        assert 'email' not in body['results'][0]['actor_detail']

    def test_AUD_13_history_oldest_first_and_field_filter(self, auth, manager, issue):
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'status': 'TRIAGED'}, format='json')
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'severity': 'HIGH'}, format='json')
        oldest = auth(manager).get(history_url(issue), {'ordering': 'created_at'}).json()['results']
        assert oldest[0]['action'] == 'CREATED'
        only = auth(manager).get(history_url(issue), {'field': 'status'}).json()
        assert [r['field'] for r in only['results']] == ['status']

    def test_AUD_14_history_respects_project_membership(self, auth, dev2, issue):
        assert auth(dev2).get(history_url(issue)).status_code == 404

    def test_AUD_15_history_requires_login(self, client, issue):
        assert client.get(history_url(issue)).status_code == 401

    def test_AUD_16_history_is_read_only(self, auth, manager, issue):
        for method in ('post', 'patch', 'delete'):
            assert getattr(auth(manager), method)(history_url(issue)).status_code == 405

    def test_AUD_17_audit_log_is_read_only_in_django_admin(self, client, db, issue):
        User.objects.create_superuser('root', 'root@bugflow.test', 'Str0ng!Pass#2026', role='ADMIN')
        client.login(username='root', password='Str0ng!Pass#2026')
        assert client.get(reverse('admin:collab_auditlog_changelist')).status_code == 200
        assert client.get(reverse('admin:collab_auditlog_add')).status_code == 403


# --------------------------------------------------------------------- merge
@pytest.fixture
def pair(project, make_issue):
    """A master bug and two reports of the same problem."""
    master = make_issue(project, title='Login fails on Safari')
    dup1 = make_issue(project, title='Cannot log in with Safari')
    dup2 = make_issue(project, title='Safari login broken')
    return master, dup1, dup2


class TestMerge:
    def test_MRG_01_master_style_merge_links_duplicates(self, auth, manager, pair):
        master, dup1, dup2 = pair
        response = auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk, dup2.pk]}, format='json')
        assert response.status_code == 200
        body = response.json()
        assert body['master'] == master.pk and sorted(body['merged']) == sorted([dup1.pk, dup2.pk])
        for dup in (dup1, dup2):
            dup.refresh_from_db()
            assert dup.is_duplicate is True and dup.duplicate_of_id == master.pk

    def test_MRG_02_duplicate_style_merge_with_master_id(self, auth, qa, pair):
        master, dup1, _ = pair
        response = auth(qa).post(merge_url(dup1), {'master_id': master.pk}, format='json')
        assert response.status_code == 200 and response.json()['merged'] == [dup1.pk]
        dup1.refresh_from_db()
        assert dup1.duplicate_of_id == master.pk

    @pytest.mark.parametrize('payload', [{}, {'duplicate_ids': [1], 'master_id': 2}, {'duplicate_ids': []}, {'duplicate_ids': 'x'}])
    def test_MRG_03_invalid_payloads_rejected(self, auth, manager, pair, payload):
        assert auth(manager).post(merge_url(pair[0]), payload, format='json').status_code == 400

    def test_MRG_04_cannot_merge_an_issue_into_itself(self, auth, manager, pair):
        master = pair[0]
        assert auth(manager).post(merge_url(master), {'duplicate_ids': [master.pk]}, format='json').status_code == 400

    def test_MRG_05_cannot_merge_across_projects(self, auth, manager, pair, other_project, make_issue):
        foreign = make_issue(other_project, title='Elsewhere')
        response = auth(manager).post(merge_url(pair[0]), {'duplicate_ids': [foreign.pk]}, format='json')
        assert response.status_code == 400 and 'different project' in str(response.json())

    def test_MRG_06_master_must_not_itself_be_a_duplicate(self, auth, manager, pair):
        master, dup1, dup2 = pair
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        response = auth(manager).post(merge_url(dup1), {'duplicate_ids': [dup2.pk]}, format='json')
        assert response.status_code == 400

    def test_MRG_07_cannot_link_a_duplicate_to_a_second_master(self, auth, manager, pair, project, make_issue):
        master, dup1, _ = pair
        other_master = make_issue(project, title='Another master')
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        response = auth(manager).post(merge_url(other_master), {'duplicate_ids': [dup1.pk]}, format='json')
        assert response.status_code == 400 and 'already a duplicate' in str(response.json())

    def test_MRG_08_repeating_a_merge_is_harmless(self, auth, manager, pair):
        master, dup1, _ = pair
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        logged = AuditLog.objects.count()
        response = auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        assert response.status_code == 200 and response.json()['merged'] == [] and response.json()['already_merged'] == [dup1.pk]
        assert AuditLog.objects.count() == logged

    def test_MRG_09_existing_duplicates_move_to_the_new_master(self, auth, manager, pair):
        master, dup1, dup2 = pair
        auth(manager).post(merge_url(dup1), {'duplicate_ids': [dup2.pk]}, format='json')   # dup2 -> dup1
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')  # dup1 -> master
        dup2.refresh_from_db()
        assert dup2.duplicate_of_id == master.pk

    def test_MRG_10_status_of_the_duplicate_is_left_alone(self, auth, manager, pair):
        master, dup1, _ = pair
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        dup1.refresh_from_db()
        assert dup1.status == 'OPEN'

    def test_MRG_11_merge_is_written_to_the_audit_trail(self, auth, manager, pair):
        master, dup1, _ = pair
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        fields = set(rows(dup1, actor=manager).values_list('field', flat=True))
        assert {'is_duplicate', 'duplicate_of'} <= fields
        assert rows(dup1, field='duplicate_of').get().new_value == f'#{master.pk}'

    def test_MRG_12_merge_notifies_the_duplicates_reporter_and_master_assignee(self, auth, manager, pair, dev):
        master, dup1, _ = pair
        Issue.objects.filter(pk=master.pk).update(assignee=dev)
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        recipients = set(Notification.objects.filter(notification_type='MERGED').values_list('recipient__username', flat=True))
        assert recipients == {'qa', 'dev'}

    @pytest.mark.parametrize('who,expected', [('manager', 200), ('admin', 200), ('qa', 200), ('lead', 200),
                                              ('dev', 403), ('viewer', 403), ('dev2', 404)])
    def test_MRG_13_who_may_merge(self, request, auth, pair, admin, who, expected, lead, viewer):
        master, dup1, _ = pair
        user = request.getfixturevalue(who)
        assert auth(user).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json').status_code == expected

    def test_MRG_14_anonymous_gets_401(self, client, pair):
        assert client.post(merge_url(pair[0]), {'duplicate_ids': [pair[1].pk]}, format='json').status_code == 401

    def test_MRG_15_unknown_ids(self, auth, manager, pair):
        master = pair[0]
        assert auth(manager).post(merge_url(master), {'duplicate_ids': [99999]}, format='json').status_code == 400
        assert auth(manager).post(merge_url(master), {'master_id': 99999}, format='json').status_code == 404
        assert auth(manager).post(merge_url(Issue(pk=99999)), {'master_id': master.pk}, format='json').status_code == 404

    def test_MRG_16_a_failed_merge_changes_nothing(self, auth, manager, pair, other_project, make_issue):
        master, dup1, _ = pair
        foreign = make_issue(other_project, title='Elsewhere')
        response = auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk, foreign.pk]}, format='json')
        assert response.status_code == 400
        dup1.refresh_from_db()
        assert dup1.is_duplicate is False

    def test_MRG_17_merged_issues_show_up_in_the_duplicate_filter(self, auth, manager, pair):
        master, dup1, _ = pair
        auth(manager).post(merge_url(master), {'duplicate_ids': [dup1.pk]}, format='json')
        titles = [r['id'] for r in auth(manager).get(BUGS, {'is_duplicate': 'true'}).json()['results']]
        assert titles == [dup1.pk]


def test_AUD_99_seed_flush_leaves_no_orphan_audit_rows(db):
    from django.core.management import call_command
    from apps.collab.models import AuditLog
    call_command('seed_data', verbosity=0)
    assert AuditLog.objects.exists()
    call_command('seed_data', '--flush', verbosity=0)
    assert AuditLog.objects.filter(issue__isnull=True).count() == 0

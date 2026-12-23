"""
Milestone 2 QA - in-app notifications (NOT-xx) and release tagging (REL-xx).
"""

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone

from apps.collab.models import Notification, Release
from apps.collab.notifications import notify_users
from apps.issues.models import Issue

BUGS = '/api/v1/bugs/'
NOTIFS = '/api/v1/notifications/'
RELEASES = '/api/v1/releases/'


def make_notification(user, message='hello', read=False, **extra):
    return Notification.objects.create(
        recipient=user, notification_type='COMMENTED', message=message, is_read=read, **extra)


# -------------------------------------------------------------- notifications
class TestNotificationTriggers:
    def test_NOT_01_assigning_an_issue_notifies_the_assignee(self, auth, manager, project, make_issue, dev2, dev):
        issue = make_issue(project, title='Bug')
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'assignee': dev.pk}, format='json')
        note = Notification.objects.get(recipient=dev)
        assert note.notification_type == 'ASSIGNED' and note.issue == issue and note.actor == manager
        assert f'ALP-{issue.pk}' in note.message

    def test_NOT_02_creating_an_issue_with_an_assignee_notifies_them(self, auth, qa, project, dev):
        auth(qa).post(BUGS, {'title': 'Assigned at creation', 'project': project.pk, 'assignee': dev.pk}, format='json')
        assert Notification.objects.filter(recipient=dev, notification_type='ASSIGNED').count() == 1

    def test_NOT_03_nobody_is_notified_about_their_own_action(self, auth, dev, project, make_issue):
        issue = make_issue(project, title='Mine')
        auth(dev).patch(f'{BUGS}{issue.pk}/', {'assignee': dev.pk}, format='json')
        assert Notification.objects.filter(recipient=dev).count() == 0

    def test_NOT_04_status_change_notifies_reporter_and_assignee_but_not_the_actor(self, auth, manager, qa, dev, issue):
        Notification.objects.all().delete()
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'status': 'TRIAGED'}, format='json')
        got = Notification.objects.filter(notification_type='STATUS_CHANGED')
        assert set(got.values_list('recipient__username', flat=True)) == {'qa', 'dev'}
        assert 'OPEN' in got.first().message and 'TRIAGED' in got.first().message

    def test_NOT_05_unchanged_status_sends_nothing(self, auth, manager, issue):
        Notification.objects.all().delete()
        auth(manager).patch(f'{BUGS}{issue.pk}/', {'severity': 'HIGH'}, format='json')
        assert Notification.objects.count() == 0

    def test_NOT_06_helper_skips_actor_duplicates_and_missing_users(self, qa, dev, manager):
        created = notify_users([qa, qa, dev, None, manager], 'msg', 'COMMENTED', actor=manager)
        assert created == 2
        assert set(Notification.objects.values_list('recipient__username', flat=True)) == {'qa', 'dev'}

    def test_NOT_07_long_messages_are_truncated_not_rejected(self, qa):
        notify_users([qa], 'x' * 1000, 'COMMENTED')
        assert len(Notification.objects.get().message) == 300


class TestNotificationApi:
    def test_NOT_10_list_returns_only_my_notifications_with_unread_count(self, auth, dev, qa):
        make_notification(dev, 'for dev 1')
        make_notification(dev, 'for dev 2', read=True)
        make_notification(qa, 'for qa')
        body = auth(dev).get(NOTIFS).json()
        assert body['count'] == 2 and body['unread_count'] == 1
        assert {n['message'] for n in body['results']} == {'for dev 1', 'for dev 2'}

    def test_NOT_11_unread_filter(self, auth, dev):
        make_notification(dev, 'a')
        make_notification(dev, 'b', read=True)
        body = auth(dev).get(NOTIFS, {'unread': 'true'}).json()
        assert [n['message'] for n in body['results']] == ['a'] and body['count'] == 1

    def test_NOT_12_newest_first(self, auth, dev):
        make_notification(dev, 'first')
        make_notification(dev, 'second')
        assert [n['message'] for n in auth(dev).get(NOTIFS).json()['results']] == ['second', 'first']

    def test_NOT_13_unread_count_endpoint(self, auth, dev):
        make_notification(dev)
        make_notification(dev)
        make_notification(dev, read=True)
        assert auth(dev).get(f'{NOTIFS}unread-count/').json() == {'unread_count': 2}

    def test_NOT_14_mark_one_read(self, auth, dev):
        a, b = make_notification(dev, 'a'), make_notification(dev, 'b')
        response = auth(dev).patch(f'{NOTIFS}{a.pk}/mark-read/')
        assert response.status_code == 200 and response.json() == {'updated': 1, 'unread_count': 1}
        a.refresh_from_db(); b.refresh_from_db()
        assert a.is_read and a.read_at is not None and not b.is_read

    def test_NOT_15_marking_read_twice_is_harmless(self, auth, dev):
        a = make_notification(dev)
        auth(dev).patch(f'{NOTIFS}{a.pk}/mark-read/')
        assert auth(dev).patch(f'{NOTIFS}{a.pk}/mark-read/').json() == {'updated': 0, 'unread_count': 0}

    def test_NOT_16_cannot_mark_someone_elses_notification(self, auth, dev, qa):
        theirs = make_notification(qa)
        assert auth(dev).patch(f'{NOTIFS}{theirs.pk}/mark-read/').status_code == 404
        theirs.refresh_from_db()
        assert theirs.is_read is False

    def test_NOT_17_mark_all_read_only_touches_my_notifications(self, auth, dev, qa):
        make_notification(dev); make_notification(dev)
        other = make_notification(qa)
        response = auth(dev).patch(f'{NOTIFS}mark-read/')
        assert response.json() == {'updated': 2, 'unread_count': 0}
        other.refresh_from_db()
        assert other.is_read is False

    def test_NOT_18_mark_selected_ids(self, auth, dev):
        a, b, c = make_notification(dev), make_notification(dev), make_notification(dev)
        response = auth(dev).patch(f'{NOTIFS}mark-read/', {'ids': [a.pk, b.pk]}, format='json')
        assert response.json() == {'updated': 2, 'unread_count': 1}

    @pytest.mark.parametrize('ids', ['abc', [1, 'x'], [True], {'a': 1}])
    def test_NOT_19_invalid_ids_rejected(self, auth, dev, ids):
        assert auth(dev).patch(f'{NOTIFS}mark-read/', {'ids': ids}, format='json').status_code == 400

    def test_NOT_20_anonymous_gets_401(self, client, dev):
        n = make_notification(dev)
        assert client.get(NOTIFS).status_code == 401
        assert client.get(f'{NOTIFS}unread-count/').status_code == 401
        assert client.patch(f'{NOTIFS}{n.pk}/mark-read/').status_code == 401
        assert client.patch(f'{NOTIFS}mark-read/').status_code == 401

    def test_NOT_21_listing_has_no_n_plus_one_queries(self, auth, dev, manager, issue):
        client = auth(dev)
        for i in range(2):
            make_notification(dev, f'n{i}', issue=issue, actor=manager)
        with CaptureQueriesContext(connection) as small:
            client.get(NOTIFS)
        for i in range(15):
            make_notification(dev, f'm{i}', issue=issue, actor=manager)
        with CaptureQueriesContext(connection) as large:
            client.get(NOTIFS)
        assert len(large) <= len(small) + 1

    def test_NOT_22_notification_carries_issue_link_and_actor(self, auth, dev, manager, issue):
        make_notification(dev, 'x', issue=issue, actor=manager)
        item = auth(dev).get(NOTIFS).json()['results'][0]
        assert item['issue'] == issue.pk and item['issue_title'] == issue.title and item['actor_detail']['username'] == 'manager'


# ------------------------------------------------------------------- releases
def release_payload(project, **extra):
    data = {'project': project.pk, 'version': 'v1.0', 'name': 'First release'}
    data.update(extra)
    return data


@pytest.fixture
def release(project, manager):
    return Release.objects.create(project=project, version='v1.0', created_by=manager)


class TestReleases:
    def test_REL_01_manager_creates_a_release(self, auth, manager, project):
        response = auth(manager).post(RELEASES, release_payload(project), format='json')
        assert response.status_code == 201
        body = response.json()
        assert body['version'] == 'v1.0' and body['status'] == 'PLANNED' and body['created_by'] == manager.pk
        assert body['progress'] == {'total': 0, 'closed': 0, 'open': 0, 'open_critical': 0, 'percent_complete': 0.0}

    def test_REL_02_project_lead_can_create(self, auth, lead, project):
        assert auth(lead).post(RELEASES, release_payload(project), format='json').status_code == 201

    @pytest.mark.parametrize('who', ['dev', 'qa', 'viewer'])
    def test_REL_03_other_members_cannot_create(self, request, auth, project, who, viewer):
        user = request.getfixturevalue(who)
        assert auth(user).post(RELEASES, release_payload(project), format='json').status_code == 403

    def test_REL_04_cannot_create_in_a_project_you_do_not_belong_to(self, auth, dev, other_project):
        assert auth(dev).post(RELEASES, release_payload(other_project), format='json').status_code == 403

    @pytest.mark.parametrize('version', ['v1.0', '1.1.0', 'v2.0.0-beta.1', '10.20', 'v1.2.3+build.5'])
    def test_REL_05_valid_versions(self, auth, manager, project, version):
        assert auth(manager).post(RELEASES, release_payload(project, version=version), format='json').status_code == 201

    @pytest.mark.parametrize('version', ['', '1', 'v1', 'abc', 'v1.0.0.0', '1.x', 'release-1', 'v1..0', '<script>'])
    def test_REL_06_invalid_versions_rejected(self, auth, manager, project, version):
        assert auth(manager).post(RELEASES, release_payload(project, version=version), format='json').status_code == 400

    def test_REL_07_version_must_be_unique_per_project_ignoring_case(self, auth, manager, project, other_project, release):
        assert auth(manager).post(RELEASES, release_payload(project, version='V1.0'), format='json').status_code == 400
        assert auth(manager).post(RELEASES, release_payload(other_project), format='json').status_code == 201

    def test_REL_08_tag_issues_and_progress_counts(self, auth, manager, project, release, make_issue):
        done = make_issue(project, title='done', status='CLOSED')
        crit = make_issue(project, title='crit', severity='CRITICAL', status='IN_PROGRESS')
        todo = make_issue(project, title='todo')
        response = auth(manager).post(f'{RELEASES}{release.pk}/issues/', {'issue_ids': [done.pk, crit.pk, todo.pk]}, format='json')
        assert response.status_code == 200
        assert response.json()['progress'] == {'total': 3, 'closed': 1, 'open': 2, 'open_critical': 1, 'percent_complete': 33.3}

    def test_REL_09_tagging_twice_does_not_duplicate(self, auth, manager, project, release, make_issue):
        issue = make_issue(project)
        for _ in range(2):
            auth(manager).post(f'{RELEASES}{release.pk}/issues/', {'issue_ids': [issue.pk]}, format='json')
        assert release.issues.count() == 1

    def test_REL_10_issues_from_another_project_or_unknown_are_rejected_atomically(self, auth, manager, project, release, other_project, make_issue):
        good = make_issue(project)
        foreign = make_issue(other_project, title='elsewhere')
        response = auth(manager).post(f'{RELEASES}{release.pk}/issues/', {'issue_ids': [good.pk, foreign.pk]}, format='json')
        assert response.status_code == 400 and release.issues.count() == 0
        assert auth(manager).post(f'{RELEASES}{release.pk}/issues/', {'issue_ids': [99999]}, format='json').status_code == 400

    @pytest.mark.parametrize('payload', [{}, {'issue_ids': []}, {'issue_ids': 'x'}, {'issue_ids': [0]}])
    def test_REL_11_invalid_issue_payloads(self, auth, manager, release, payload):
        assert auth(manager).post(f'{RELEASES}{release.pk}/issues/', payload, format='json').status_code == 400

    def test_REL_12_list_and_untag_issues(self, auth, manager, project, release, make_issue):
        issue = make_issue(project, title='tagged')
        release.issues.add(issue)
        assert [i['title'] for i in auth(manager).get(f'{RELEASES}{release.pk}/issues/').json()] == ['tagged']
        assert auth(manager).delete(f'{RELEASES}{release.pk}/issues/{issue.pk}/').status_code == 204
        assert release.issues.count() == 0
        assert auth(manager).delete(f'{RELEASES}{release.pk}/issues/{issue.pk}/').status_code == 404

    def test_REL_13_developers_can_read_but_not_tag(self, auth, dev, project, release, make_issue):
        issue = make_issue(project)
        assert auth(dev).get(f'{RELEASES}{release.pk}/').status_code == 200
        assert auth(dev).get(f'{RELEASES}{release.pk}/issues/').status_code == 200
        assert auth(dev).post(f'{RELEASES}{release.pk}/issues/', {'issue_ids': [issue.pk]}, format='json').status_code == 403

    def test_REL_14_non_members_get_404(self, auth, dev2, release):
        assert auth(dev2).get(f'{RELEASES}{release.pk}/').status_code == 404
        assert auth(dev2).get(f'{RELEASES}{release.pk}/issues/').status_code == 404
        assert auth(dev2).get(RELEASES).json()['count'] == 0

    def test_REL_15_list_filters_by_project_and_status(self, auth, manager, project, other_project, release):
        Release.objects.create(project=project, version='v1.1', status='RELEASED')
        Release.objects.create(project=other_project, version='v9.0')
        assert auth(manager).get(RELEASES).json()['count'] == 3
        assert auth(manager).get(RELEASES, {'project': project.pk}).json()['count'] == 2
        assert [r['version'] for r in auth(manager).get(RELEASES, {'status': 'RELEASED'}).json()['results']] == ['v1.1']

    def test_REL_16_publishing_stamps_the_date_and_notifies_the_team(self, auth, manager, project, release, make_issue, dev):
        issue = make_issue(project, title='shipped', assignee=dev)
        release.issues.add(issue)
        Notification.objects.all().delete()
        response = auth(manager).patch(f'{RELEASES}{release.pk}/', {'status': 'RELEASED'}, format='json')
        assert response.status_code == 200 and response.json()['status'] == 'RELEASED'
        release.refresh_from_db()
        assert release.release_date == timezone.localdate()
        assert set(Notification.objects.filter(notification_type='RELEASE').values_list('recipient__username', flat=True)) == {'qa', 'dev'}

    def test_REL_17_publishing_twice_notifies_once(self, auth, manager, project, release, make_issue):
        release.issues.add(make_issue(project))
        auth(manager).patch(f'{RELEASES}{release.pk}/', {'status': 'RELEASED'}, format='json')
        count = Notification.objects.filter(notification_type='RELEASE').count()
        auth(manager).patch(f'{RELEASES}{release.pk}/', {'status': 'RELEASED'}, format='json')
        assert Notification.objects.filter(notification_type='RELEASE').count() == count

    def test_REL_18_edit_rules(self, auth, manager, lead, dev, qa, release):
        assert auth(dev).patch(f'{RELEASES}{release.pk}/', {'name': 'x'}, format='json').status_code == 403
        assert auth(qa).patch(f'{RELEASES}{release.pk}/', {'name': 'x'}, format='json').status_code == 403
        assert auth(lead).patch(f'{RELEASES}{release.pk}/', {'name': 'Lead edit'}, format='json').status_code == 200
        release.refresh_from_db()
        assert release.name == 'Lead edit'

    def test_REL_19_cannot_move_a_release_to_another_project(self, auth, manager, release, other_project):
        assert auth(manager).patch(f'{RELEASES}{release.pk}/', {'project': other_project.pk}, format='json').status_code == 400

    def test_REL_20_renaming_to_an_existing_version_is_rejected_but_keeping_it_is_fine(self, auth, manager, project, release):
        Release.objects.create(project=project, version='v2.0')
        assert auth(manager).patch(f'{RELEASES}{release.pk}/', {'version': 'v2.0'}, format='json').status_code == 400
        assert auth(manager).patch(f'{RELEASES}{release.pk}/', {'version': 'v1.0', 'name': 'same'}, format='json').status_code == 200

    def test_REL_21_deleting_a_release_keeps_its_issues(self, auth, manager, dev, project, release, make_issue):
        issue = make_issue(project)
        release.issues.add(issue)
        assert auth(dev).delete(f'{RELEASES}{release.pk}/').status_code == 403
        assert auth(manager).delete(f'{RELEASES}{release.pk}/').status_code == 204
        assert Issue.objects.filter(pk=issue.pk).exists()

    def test_REL_22_anonymous_gets_401(self, client, release):
        assert client.get(RELEASES).status_code == 401
        assert client.get(f'{RELEASES}{release.pk}/').status_code == 401
        assert client.post(RELEASES, {}, format='json').status_code == 401

    def test_REL_23_listing_has_no_n_plus_one_queries(self, auth, manager, project, make_issue):
        def add(start, count):
            for i in range(start, start + count):
                r = Release.objects.create(project=project, version=f'v{i}.0')
                r.issues.add(make_issue(project, title=f'i{i}'))
        client = auth(manager)
        add(1, 2)
        with CaptureQueriesContext(connection) as small:
            client.get(RELEASES)
        add(3, 12)
        with CaptureQueriesContext(connection) as large:
            client.get(RELEASES)
        assert len(large) <= len(small) + 1

    def test_REL_24_progress_matches_the_issue_list_for_the_same_project(self, auth, manager, project, release, make_issue):
        for i in range(4):
            issue = make_issue(project, title=f'r{i}', status='CLOSED' if i < 3 else 'OPEN')
            release.issues.add(issue)
        progress = auth(manager).get(f'{RELEASES}{release.pk}/').json()['progress']
        in_release = auth(manager).get(f'{RELEASES}{release.pk}/issues/').json()
        assert progress['total'] == len(in_release) == 4
        assert progress['closed'] == sum(1 for i in in_release if i['status'] == 'CLOSED') == 3
        assert progress['percent_complete'] == 75.0

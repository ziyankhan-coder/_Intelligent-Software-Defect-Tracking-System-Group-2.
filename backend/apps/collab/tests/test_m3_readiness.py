"""Milestone 3 QA - Release Readiness Scorecard (RDY-xx)."""

import pytest

from apps.collab.models import Release
from apps.collab.readiness import (CRITICAL_PENALTY, READY_MIN_CLOSED_PERCENT, build_scorecard, qa_outcomes)

RELEASES = '/api/v1/releases/'


@pytest.fixture
def release(project, manager):
    return Release.objects.create(project=project, version='v1.0', created_by=manager)


def move(issue, *statuses):
    """Walk an issue through statuses with save() so the audit trail records each step."""
    from collections import deque
    from django.core.exceptions import ValidationError
    from apps.issues import workflow

    mapping = (
        getattr(workflow, "ALLOWED_TRANSITIONS", None)
        or getattr(workflow, "TRANSITIONS", None)
        or getattr(workflow, "VALID_TRANSITIONS", None)
        or {}
    )

    def find_path(start, goal):
        if start == goal:
            return []
        if not mapping or start not in mapping:
            return [goal]
        queue = deque([(start, [])])
        seen = {start}
        while queue:
            curr, path = queue.popleft()
            for nxt in mapping.get(curr, []):
                if nxt == goal:
                    return path + [nxt]
                if nxt not in seen:
                    seen.add(nxt)
                    queue.append((nxt, path + [nxt]))
        return [goal]

    for target in statuses:
        if issue.status == target:
            continue
        prev_status = issue.status
        try:
            issue.status = target
            issue.save()
        except ValidationError:
            issue.status = prev_status
            path = find_path(prev_status, target)
            for step_status in path:
                issue.status = step_status
                issue.save()

def tagged(release, make_issue, project, count, **kw):
    issues = [make_issue(project, title=f'i{n}-{kw.get("title", "")}', **{k: v for k, v in kw.items() if k != 'title'}) for n in range(count)]
    release.issues.add(*issues)
    return issues


def card(auth, user, release):
    response = auth(user).get(f'{RELEASES}{release.pk}/readiness/')
    assert response.status_code == 200
    return response.json()


class TestScorecard:
    def test_RDY_01_empty_release_is_not_ready(self, auth, manager, release):
        body = card(auth, manager, release)
        assert body['verdict'] == 'NOT_READY' and body['score'] == 0 and body['issues']['total'] == 0

    def test_RDY_02_fully_closed_and_qa_passed_is_ready(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 4):
            move(issue, 'QA_TESTING', 'CLOSED')
        body = card(auth, manager, release)
        assert body['verdict'] == 'READY' and body['score'] == 100
        assert body['qa'] == {'pass_rate': 100.0, 'passed': 4, 'failed': 0, 'checked': 4}
        assert all(check['passed'] for check in body['checks'])

    def test_RDY_03_any_open_critical_blocks_the_release(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 9):
            move(issue, 'QA_TESTING', 'CLOSED')
        tagged(release, make_issue, project, 1, severity='CRITICAL', status='IN_PROGRESS')
        body = card(auth, manager, release)
        assert body['verdict'] == 'NOT_READY' and body['issues']['open_critical'] == 1

    def test_RDY_04_closed_critical_does_not_block(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 3, severity='CRITICAL'):
            move(issue, 'QA_TESTING', 'CLOSED')
        assert card(auth, manager, release)['verdict'] == 'READY'

    def test_RDY_05_mostly_done_but_below_threshold_is_at_risk(self, auth, manager, release, project, make_issue):
        done = tagged(release, make_issue, project, 8)
        for issue in done:
            move(issue, 'QA_TESTING', 'CLOSED')
        tagged(release, make_issue, project, 2, status='IN_PROGRESS')   # 80% closed < 90%
        body = card(auth, manager, release)
        assert body['verdict'] == 'AT_RISK' and body['issues']['closed_percent'] == 80.0

    def test_RDY_06_threshold_boundary_is_inclusive(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 9):
            move(issue, 'QA_TESTING', 'CLOSED')
        tagged(release, make_issue, project, 1, status='IN_PROGRESS')
        body = card(auth, manager, release)
        assert body['issues']['closed_percent'] == READY_MIN_CLOSED_PERCENT == 90.0
        assert body['verdict'] == 'READY'  # exactly 90% closed, QA 100%, nothing critical or reopened

    def test_RDY_07_failed_qa_then_fixed_counts_the_latest_outcome(self, auth, manager, release, project, make_issue):
        (issue,) = tagged(release, make_issue, project, 1)
        move(issue, 'QA_TESTING', 'REOPENED', 'IN_PROGRESS', 'QA_TESTING', 'CLOSED')
        assert qa_outcomes(release) == {issue.pk: 'PASS'}

    def test_RDY_08_failing_qa_below_70_percent_is_not_ready(self, auth, manager, release, project, make_issue):
        issues = tagged(release, make_issue, project, 10)
        for issue in issues[:6]:
            move(issue, 'QA_TESTING', 'CLOSED')
        for issue in issues[6:]:
            move(issue, 'QA_TESTING', 'REOPENED')
        body = card(auth, manager, release)
        assert body['qa'] == {'pass_rate': 60.0, 'passed': 6, 'failed': 4, 'checked': 10}
        assert body['verdict'] == 'NOT_READY'

    def test_RDY_09_qa_between_70_and_90_is_at_risk(self, auth, manager, release, project, make_issue):
        issues = tagged(release, make_issue, project, 10)
        for issue in issues[:8]:
            move(issue, 'QA_TESTING', 'CLOSED')
        for issue in issues[8:]:
            move(issue, 'QA_TESTING', 'REOPENED', 'IN_PROGRESS', 'QA_TESTING', 'CLOSED')
            move(issue, 'QA_TESTING', 'REOPENED')
        body = card(auth, manager, release)
        assert body['qa']['pass_rate'] == 80.0   # latest outcome per issue: 8 pass, 2 fail
        assert body['verdict'] == 'AT_RISK'       # above the 70% floor, below the 90% bar

    def test_RDY_10_no_qa_results_is_not_counted_against_the_release(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 3, status='CLOSED'):
            pass
        body = card(auth, manager, release)
        assert body['qa'] == {'pass_rate': None, 'passed': 0, 'failed': 0, 'checked': 0}
        assert body['verdict'] == 'READY'
        assert 'No QA results' in next(c['detail'] for c in body['checks'] if c['name'].startswith('QA pass rate'))

    def test_RDY_11_reopened_bug_is_flagged(self, auth, manager, release, project, make_issue):
        tagged(release, make_issue, project, 1, status='REOPENED')
        body = card(auth, manager, release)
        assert body['issues']['reopened'] == 1
        assert next(c for c in body['checks'] if c['name'] == 'No reopened bugs')['passed'] is False

    def test_RDY_12_sprint_completion_is_reported_as_unavailable_not_invented(self, auth, manager, release):
        sprint = card(auth, manager, release)['sprint_completion']
        assert sprint['available'] is False and sprint['percent'] is None and sprint['note']

    def test_RDY_13_score_averages_the_available_signals(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 3):
            move(issue, 'QA_TESTING', 'CLOSED')
        tagged(release, make_issue, project, 1, severity='CRITICAL', status='IN_PROGRESS')
        body = card(auth, manager, release)
        expected = round((75.0 + 100.0 + max(0, 100 - CRITICAL_PENALTY)) / 3)
        assert body['score'] == expected

    def test_RDY_14_scorecard_matches_the_release_progress_endpoint(self, auth, manager, release, project, make_issue):
        for issue in tagged(release, make_issue, project, 5):
            move(issue, 'QA_TESTING', 'CLOSED')
        tagged(release, make_issue, project, 2, severity='CRITICAL', status='OPEN')
        progress = auth(manager).get(f'{RELEASES}{release.pk}/').json()['progress']
        issues = card(auth, manager, release)['issues']
        assert (issues['total'], issues['closed'], issues['open'], issues['open_critical']) == (
            progress['total'], progress['closed'], progress['open'], progress['open_critical'])

    def test_RDY_15_other_releases_issues_do_not_leak_in(self, auth, manager, release, project, make_issue):
        other = Release.objects.create(project=project, version='v2.0')
        for issue in tagged(other, make_issue, project, 3, severity='CRITICAL', status='OPEN'):
            pass
        assert card(auth, manager, release)['issues']['total'] == 0

    def test_RDY_16_project_members_can_read_it(self, auth, dev, qa, release):
        assert auth(dev).get(f'{RELEASES}{release.pk}/readiness/').status_code == 200
        assert auth(qa).get(f'{RELEASES}{release.pk}/readiness/').status_code == 200

    def test_RDY_17_non_members_get_404_and_anonymous_401(self, auth, client, dev2, release):
        assert auth(dev2).get(f'{RELEASES}{release.pk}/readiness/').status_code == 404
        assert client.get(f'{RELEASES}{release.pk}/readiness/').status_code == 401

    def test_RDY_18_unknown_release_404(self, auth, manager):
        assert auth(manager).get(f'{RELEASES}99999/readiness/').status_code == 404

    def test_RDY_19_scorecard_is_read_only(self, auth, manager, release):
        assert auth(manager).post(f'{RELEASES}{release.pk}/readiness/', {}, format='json').status_code == 405

    def test_RDY_20_build_scorecard_has_no_n_plus_one(self, auth, manager, release, project, make_issue, django_assert_max_num_queries):
        for issue in tagged(release, make_issue, project, 30):
            move(issue, 'QA_TESTING', 'CLOSED')
        with django_assert_max_num_queries(12):
            build_scorecard(release)

"""
Milestone 3 (Week 6) - Release Readiness Scorecard. Owner: Nandhini.

GET /api/v1/releases/<id>/readiness/

Combines three signals the plan asks for, plus the share of issues closed:
  * QA pass rate   - of the release's issues that left QA_TESTING, how many were CLOSED
                     (their latest QA outcome, read from the audit trail)
  * Open critical  - critical issues in the release that are not closed
  * Sprint completion - not available until sprints_app has real models (reported honestly as null)

Thresholds are constants so the team can tune them in one place.
"""

from rest_framework import permissions
from rest_framework.generics import get_object_or_404
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.issues.models import IssueSeverity, IssueStatus

from .api_views import release_queryset
from .models import AuditLog

READY_MIN_CLOSED_PERCENT = 90.0
READY_MIN_QA_PASS_RATE = 90.0
NOT_READY_BELOW_QA_PASS_RATE = 70.0
CRITICAL_PENALTY = 34  # each open critical issue removes this many points from that component


def qa_outcomes(release):
    """{issue_id: 'PASS' | 'FAIL'} - the latest time each issue left QA_TESTING."""
    rows = (AuditLog.objects
            .filter(issue__in=release.issues.all(), field='status', old_value=IssueStatus.QA_TESTING)
            .order_by('created_at', 'id')
            .values_list('issue_id', 'new_value'))
    outcome = {}
    for issue_id, new_value in rows:
        outcome[issue_id] = 'PASS' if new_value == IssueStatus.CLOSED else 'FAIL'
    return outcome


def _percent(part, whole):
    return round(100 * part / whole, 1) if whole else None


def build_scorecard(release):
    issues = release.issues.all()
    total = issues.count()
    closed = issues.filter(status=IssueStatus.CLOSED).count()
    open_critical = issues.filter(severity=IssueSeverity.CRITICAL).exclude(status=IssueStatus.CLOSED).count()
    reopened = issues.filter(status=IssueStatus.REOPENED).count()

    outcomes = qa_outcomes(release)
    passed = sum(1 for v in outcomes.values() if v == 'PASS')
    qa_rate = _percent(passed, len(outcomes))
    closed_percent = _percent(closed, total)

    checks = [
        {'name': 'Issues tagged', 'passed': total > 0,
         'detail': f'{total} issue(s) in this release'},
        {'name': 'No open critical bugs', 'passed': open_critical == 0,
         'detail': f'{open_critical} open critical'},
        {'name': f'At least {READY_MIN_CLOSED_PERCENT:g}% closed',
         'passed': closed_percent is not None and closed_percent >= READY_MIN_CLOSED_PERCENT,
         'detail': f'{closed_percent if closed_percent is not None else 0}% closed ({closed}/{total})'},
        {'name': f'QA pass rate at least {READY_MIN_QA_PASS_RATE:g}%',
         'passed': qa_rate is None or qa_rate >= READY_MIN_QA_PASS_RATE,
         'detail': (f'{qa_rate}% ({passed}/{len(outcomes)} issues passed QA)' if qa_rate is not None
                    else 'No QA results recorded yet (not counted against the release)')},
        {'name': 'No reopened bugs', 'passed': reopened == 0, 'detail': f'{reopened} reopened'},
    ]

    if total == 0 or open_critical > 0 or (qa_rate is not None and qa_rate < NOT_READY_BELOW_QA_PASS_RATE):
        verdict = 'NOT_READY'
    elif all(c['passed'] for c in checks):
        verdict = 'READY'
    else:
        verdict = 'AT_RISK'

    components = []
    if closed_percent is not None:
        components.append(closed_percent)
    if qa_rate is not None:
        components.append(qa_rate)
    if total:
        components.append(max(0, 100 - CRITICAL_PENALTY * open_critical))
    score = round(sum(components) / len(components)) if components else 0

    return {
        'release': {'id': release.pk, 'version': release.version, 'name': release.name,
                    'status': release.status, 'project': release.project_id},
        'verdict': verdict,
        'score': score,
        'issues': {'total': total, 'closed': closed, 'open': total - closed,
                   'closed_percent': closed_percent, 'open_critical': open_critical, 'reopened': reopened},
        'qa': {'pass_rate': qa_rate, 'passed': passed, 'failed': len(outcomes) - passed, 'checked': len(outcomes)},
        'sprint_completion': {'available': False, 'percent': None,
                              'note': 'Sprint data is not available yet (sprints_app has no models on main).'},
        'checks': checks,
    }


class ReleaseReadinessView(APIView):
    """404 for releases in projects the user does not belong to, like every other release endpoint."""
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        release = get_object_or_404(release_queryset(request.user), pk=pk)
        return Response(build_scorecard(release))

"""
Executive Quality Analytics endpoint (GET /api/v1/bugs/analytics/) - tests ANA-xx.
The page used to fall back to mock data because this endpoint did not exist.
"""

from datetime import timedelta

from django.utils import timezone

from apps.issues.models import Issue

URL = '/api/v1/bugs/analytics/'


def close(issue, hours):
    created = issue.created_at
    Issue.objects.filter(pk=issue.pk).update(
        status='CLOSED', resolved_at=created + timedelta(hours=hours)
    )


class TestAnalytics:
    def test_ANA_01_requires_login(self, client):
        assert client.get(URL).status_code == 401

    def test_ANA_02_empty_state_is_valid(self, auth, manager):
        data = auth(manager).get(URL).json()
        assert data['kpis']['totalDefects'] == 0
        assert len(data['trend30d']) == 30
        assert data['categories'] == []

    def test_ANA_03_kpis_and_severity_match_data(self, auth, manager, project, make_issue):
        make_issue(project, severity='CRITICAL', module='Auth')
        make_issue(project, severity='HIGH', module='Auth')
        closed = make_issue(project, severity='LOW', module='API')
        close(closed, 10)
        data = auth(manager).get(URL).json()
        kpis = data['kpis']
        assert (kpis['totalDefects'], kpis['openDefects'], kpis['resolvedDefects']) == (3, 2, 1)
        assert kpis['criticalCount'] == 1
        assert data['severityDistribution'] == {
            'critical': 1, 'high': 1, 'medium': 0, 'low': 1, 'trivial': 0,
        }

    def test_ANA_04_all_views_agree(self, auth, manager, project, make_issue):
        for sev, mod in [('CRITICAL', 'Auth'), ('HIGH', 'API'), ('LOW', '')]:
            make_issue(project, severity=sev, module=mod)
        close(make_issue(project, module='API'), 5)
        data = auth(manager).get(URL).json()
        from_categories = sum(c['open'] + c['resolved'] for c in data['categories'])
        from_severity = sum(data['severityDistribution'].values())
        assert from_categories == from_severity == data['kpis']['totalDefects'] == 4
        assert any(c['category'] == 'Uncategorized' for c in data['categories'])

    def test_ANA_05_average_resolution_hours(self, auth, manager, project, make_issue):
        close(make_issue(project), 10)
        close(make_issue(project), 20)
        assert auth(manager).get(URL).json()['kpis']['avgResolutionHours'] == 15.0

    def test_ANA_06_trend_counts_today(self, auth, manager, project, make_issue):
        make_issue(project)
        make_issue(project)
        trend = auth(manager).get(URL).json()['trend30d']
        assert trend[-1]['date'] == timezone.localdate().isoformat()
        assert trend[-1]['reported'] == 2 and trend[-1]['netOpen'] == 2
        assert sum(d['reported'] for d in trend) == 2

    def test_ANA_07_old_open_bug_counts_in_starting_backlog(self, auth, manager, project, make_issue):
        old = make_issue(project)
        Issue.objects.filter(pk=old.pk).update(created_at=timezone.now() - timedelta(days=60))
        trend = auth(manager).get(URL).json()['trend30d']
        assert trend[0]['netOpen'] == 1 and trend[-1]['netOpen'] == 1

    def test_ANA_08_member_sees_only_own_projects(self, auth, dev, project, other_project, make_issue):
        make_issue(project)
        make_issue(other_project)
        assert auth(dev).get(URL).json()['kpis']['totalDefects'] == 1

    def test_ANA_09_project_filter(self, auth, manager, project, other_project, make_issue):
        make_issue(project)
        make_issue(other_project)
        make_issue(other_project)
        data = auth(manager).get(f'{URL}?project={other_project.pk}').json()
        assert data['kpis']['totalDefects'] == 2

    def test_ANA_10_bad_project_param_rejected(self, auth, manager):
        assert auth(manager).get(f'{URL}?project=abc').status_code == 400

    def test_ANA_11_not_shadowed_by_issue_detail(self, auth, manager):
        assert auth(manager).get(URL).status_code == 200

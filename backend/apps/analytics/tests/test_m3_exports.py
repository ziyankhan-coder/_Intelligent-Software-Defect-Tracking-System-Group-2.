"""
Milestone 3 QA - CSV export (CSV-xx), PDF quality report (PDF-xx) and data consistency (CON-xx).
CON tests prove the >=99% consistency target between exports, the dashboard summary and raw SQL.
"""

import csv
import io
import random
from datetime import timedelta

import pytest
from django.db import connection
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from pypdf import PdfReader

from apps.analytics.exports import SEVERITIES, STATUSES, quality_data, safe_cell
from apps.issues.models import Issue, IssuePriority, IssueSeverity, IssueStatus

CSV_URL = '/api/v1/analytics/export/csv/'
PDF_URL = '/api/v1/analytics/report/pdf/'
SUMMARY = '/api/v1/bugs/summary/'


def read_csv(response):
    assert response.status_code == 200, getattr(response, 'content', b'')[:200]
    raw = b''.join(response.streaming_content).decode('utf-8-sig')
    return list(csv.DictReader(io.StringIO(raw)))


def pdf_text(response):
    reader = PdfReader(io.BytesIO(response.content))
    return '\n'.join(page.extract_text() for page in reader.pages)


@pytest.fixture
def dataset(project, other_project, make_issue, dev, qa, manager, dev2):
    """60 issues over two projects with a spread of severities, statuses and assignees (repeatable)."""
    rng = random.Random(7)
    severities = SEVERITIES
    statuses = STATUSES
    priorities = [p for p, _ in IssuePriority.choices]
    now = timezone.now()
    issues = []
    for i in range(60):
        proj = project if i % 3 else other_project
        assignee = rng.choice([dev, qa, None]) if proj is project else rng.choice([dev2, None])
        status = rng.choice(statuses)
        issue = make_issue(proj, title=f'Bug {i}', severity=rng.choice(severities), priority=rng.choice(priorities),
                           status=status, assignee=assignee, module=rng.choice(['auth', 'ui', 'api']))
        if status == IssueStatus.CLOSED:
            Issue.objects.filter(pk=issue.pk).update(
                created_at=now - timedelta(hours=30), resolved_at=now - timedelta(hours=30) + timedelta(hours=rng.choice([2, 4, 6])))
        issues.append(issue)
    return issues


# ------------------------------------------------------------------------ CSV
class TestCsvExport:
    def test_CSV_01_headers_and_attachment(self, auth, manager, dataset):
        response = auth(manager).get(CSV_URL)
        assert response.status_code == 200
        assert response['Content-Type'].startswith('text/csv')
        assert response['Content-Disposition'].startswith('attachment; filename="bugflow_issues_')
        assert response['X-Content-Type-Options'] == 'nosniff' and response['Cache-Control'] == 'no-store'
        body = b''.join(response.streaming_content)
        assert body.startswith(b'\xef\xbb\xbf')
        assert body.decode('utf-8-sig').splitlines()[0].startswith('ticket,title,type,status,severity,priority,project')

    def test_CSV_02_is_really_streamed(self, auth, manager, dataset):
        assert auth(manager).get(CSV_URL).streaming is True

    def test_CSV_03_requires_login(self, client, db):
        assert client.get(CSV_URL).status_code == 401

    def test_CSV_04_manager_gets_everything(self, auth, manager, dataset):
        assert len(read_csv(auth(manager).get(CSV_URL))) == 60

    def test_CSV_05_developer_gets_only_member_projects(self, auth, dev, dataset, project):
        rows = read_csv(auth(dev).get(CSV_URL))
        expected = Issue.objects.filter(project=project).count()
        assert len(rows) == expected and {r['project'] for r in rows} == {project.name}

    def test_CSV_06_ticket_key_uses_project_key_and_id(self, auth, manager, project, make_issue):
        issue = make_issue(project, title='keyed')
        row = read_csv(auth(manager).get(CSV_URL, {'project': project.pk}))[0]
        assert row['ticket'] == f'ALP-{issue.pk}'

    @pytest.mark.parametrize('params, check', [
        ({'status': 'closed'}, lambda r: r['status'] == 'CLOSED'),
        ({'severity': 'CRITICAL'}, lambda r: r['severity'] == 'CRITICAL'),
        ({'priority': 'URGENT'}, lambda r: r['priority'] == 'URGENT'),
        ({'module': 'AUTH'}, lambda r: r['module'] == 'auth'),
        ({'unassigned': 'true'}, lambda r: r['assignee'] == ''),
    ])
    def test_CSV_07_filters(self, auth, manager, dataset, params, check):
        rows = read_csv(auth(manager).get(CSV_URL, params))
        assert rows and all(check(r) for r in rows)

    def test_CSV_08_filter_counts_match_the_database(self, auth, manager, dataset, project):
        rows = read_csv(auth(manager).get(CSV_URL, {'project': project.pk, 'severity': 'HIGH', 'status': 'OPEN'}))
        assert len(rows) == Issue.objects.filter(project=project, severity='HIGH', status='OPEN').count()

    def test_CSV_09_assignee_filter(self, auth, manager, dataset, dev):
        rows = read_csv(auth(manager).get(CSV_URL, {'assignee': dev.pk}))
        assert len(rows) == Issue.objects.filter(assignee=dev).count() > 0

    def test_CSV_10_date_filter(self, auth, manager, dataset):
        tomorrow = (timezone.localdate() + timedelta(days=1)).isoformat()
        assert read_csv(auth(manager).get(CSV_URL, {'created_after': tomorrow})) == []
        assert len(read_csv(auth(manager).get(CSV_URL, {'created_before': tomorrow}))) == 60

    @pytest.mark.parametrize('params', [
        {'severity': 'SEVERE'}, {'status': 'DONE'}, {'project': 'abc'}, {'project': '0'},
        {'assignee': 'x'}, {'created_after': 'yesterday'}, {'report': 'everything'},
    ])
    def test_CSV_11_bad_filters_are_400_not_a_full_dump(self, auth, manager, dataset, params):
        assert auth(manager).get(CSV_URL, params).status_code == 400

    def test_CSV_12_unknown_and_foreign_projects_are_404(self, auth, dev, other_project, dataset):
        assert auth(dev).get(CSV_URL, {'project': other_project.pk}).status_code == 404
        assert auth(dev).get(CSV_URL, {'project': 99999}).status_code == 404

    def test_CSV_13_member_of_empty_project_gets_header_only(self, auth, dev, project):
        response = auth(dev).get(CSV_URL, {'project': project.pk})
        assert response.status_code == 200 and read_csv(response) == []

    def test_CSV_14_formula_injection_is_neutralised(self, auth, manager, project, make_issue):
        for title in ['=HYPERLINK("http://evil","x")', '+1+1', '-2+3', '@SUM(A1)', '\tTAB']:
            make_issue(project, title=title)
        titles = [r['title'] for r in read_csv(auth(manager).get(CSV_URL))]
        assert len(titles) == 5 and all(t.startswith("'") for t in titles)

    def test_CSV_15_commas_quotes_newlines_and_unicode_round_trip(self, auth, manager, project, make_issue):
        tricky = 'Crash, "login"\nline two - நன்றி ✓'
        make_issue(project, title=tricky, module='a,b')
        row = read_csv(auth(manager).get(CSV_URL))[0]
        assert row['title'] == tricky and row['module'] == 'a,b'

    def test_CSV_16_large_export_is_complete_and_in_order(self, auth, manager, project, qa):
        Issue.objects.bulk_create([Issue(title=f'Bulk {i}', project=project, reporter=qa) for i in range(1300)])
        rows = read_csv(auth(manager).get(CSV_URL))
        assert len(rows) == 1300
        ids = [int(r['ticket'].split('-')[1]) for r in rows]
        assert ids == sorted(ids) and len(set(ids)) == 1300

    def test_CSV_17_query_count_does_not_grow_with_rows(self, auth, manager, project, make_issue):
        client = auth(manager)
        for i in range(5):
            make_issue(project, title=f's{i}')
        with CaptureQueriesContext(connection) as small:
            read_csv(client.get(CSV_URL))
        for i in range(60):
            make_issue(project, title=f'l{i}')
        with CaptureQueriesContext(connection) as large:
            read_csv(client.get(CSV_URL))
        assert len(large) <= len(small) + 1

    def test_CSV_18_summary_report_one_row_per_project(self, auth, manager, dataset, project, other_project):
        rows = read_csv(auth(manager).get(CSV_URL, {'report': 'summary'}))
        assert {r['key'] for r in rows} == {'ALP', 'BET'}
        for row in rows:
            qs = Issue.objects.filter(project__key=row['key'])
            assert int(row['total']) == qs.count()
            assert int(row['closed']) == qs.filter(status='CLOSED').count()
            assert int(row['open']) == qs.exclude(status='CLOSED').count()
            assert int(row['CRITICAL']) == qs.filter(severity='CRITICAL').count()

    def test_CSV_19_summary_respects_visibility(self, auth, dev, dataset):
        rows = read_csv(auth(dev).get(CSV_URL, {'report': 'summary'}))
        assert [r['key'] for r in rows] == ['ALP']

    @pytest.mark.parametrize('value, expected', [
        ('plain', 'plain'), ('=1+1', "'=1+1"), ('+x', "'+x"), ('-x', "'-x"), ('@x', "'@x"),
        (None, ''), (12, '12'), ('ok = fine', 'ok = fine'),
    ])
    def test_CSV_20_safe_cell(self, value, expected):
        assert safe_cell(value) == expected


# ------------------------------------------------------------------------ PDF
class TestPdfReport:
    def test_PDF_01_valid_pdf_with_headers(self, auth, manager, dataset):
        response = auth(manager).get(PDF_URL)
        assert response.status_code == 200 and response['Content-Type'] == 'application/pdf'
        assert response['Content-Disposition'].startswith('attachment; filename="bugflow_quality_report_')
        assert response.content.startswith(b'%PDF') and len(PdfReader(io.BytesIO(response.content)).pages) >= 1

    def test_PDF_02_requires_login(self, client, db):
        assert client.get(PDF_URL).status_code == 401

    def test_PDF_03_contains_the_headline_numbers(self, auth, manager, dataset):
        text = pdf_text(auth(manager).get(PDF_URL))
        data = quality_data(Issue.objects.all())
        assert 'BugFlow Project Quality Report' in text
        assert str(data['total']) in text and f'{data["fix_rate"]}%' in text
        for severity in ('Critical', 'High', 'Medium', 'Low', 'Trivial'):
            assert severity in text

    def test_PDF_04_project_scope_and_name(self, auth, manager, dataset, project):
        text = pdf_text(auth(manager).get(PDF_URL, {'project': project.pk}))
        assert project.name in text and f'project={project.pk}' in text.replace(' ', '')

    def test_PDF_05_non_member_project_is_404(self, auth, dev, other_project, dataset):
        assert auth(dev).get(PDF_URL, {'project': other_project.pk}).status_code == 404

    def test_PDF_06_developer_report_only_counts_visible_issues(self, auth, dev, dataset, project):
        text = pdf_text(auth(dev).get(PDF_URL))
        assert str(Issue.objects.filter(project=project).count()) in text

    def test_PDF_07_hostile_titles_do_not_break_the_report(self, auth, manager, project, make_issue):
        make_issue(project, title='<b>bold</b> & <script>alert(1)</script> </para>', severity='CRITICAL')
        make_issue(project, title='x' * 300, severity='CRITICAL')
        response = auth(manager).get(PDF_URL)
        assert response.status_code == 200 and response.content.startswith(b'%PDF')

    def test_PDF_08_empty_project_still_produces_a_report(self, auth, manager, project):
        response = auth(manager).get(PDF_URL, {'project': project.pk})
        assert response.status_code == 200
        text = pdf_text(response)
        assert 'No critical issue is open' in text and 'No issues are assigned yet' in text

    def test_PDF_09_filters_apply(self, auth, manager, dataset):
        text = pdf_text(auth(manager).get(PDF_URL, {'severity': 'CRITICAL'}))
        assert str(Issue.objects.filter(severity='CRITICAL').count()) in text and 'severity=CRITICAL' in text.replace(' ', '')

    def test_PDF_10_bad_filter_is_400(self, auth, manager, dataset):
        assert auth(manager).get(PDF_URL, {'status': 'NOPE'}).status_code == 400

    def test_PDF_11_open_critical_list_is_listed(self, auth, manager, project, make_issue):
        issue = make_issue(project, title='Payment page crashes', severity='CRITICAL', status='IN_PROGRESS')
        text = pdf_text(auth(manager).get(PDF_URL))
        assert f'ALP-{issue.pk}' in text and 'Payment page crashes' in text


# ---------------------------------------------------------------- consistency
def raw_counts(column, where='', params=()):
    table = Issue._meta.db_table
    with connection.cursor() as cursor:
        cursor.execute(f'SELECT {column}, COUNT(*) FROM {table} {where} GROUP BY {column}', params)
        return dict(cursor.fetchall())


class TestConsistency:
    """Every figure is checked three ways; the pass rate must be >= 99% (it should be exactly 100%)."""

    def _comparisons(self, auth, manager):
        summary = auth(manager).get(SUMMARY).json()
        data = quality_data(Issue.objects.all())
        severity_sql = raw_counts('severity')
        status_sql = raw_counts('status')
        priority_sql = raw_counts('priority')
        pairs = [(summary['total'], data['total'], sum(severity_sql.values()))]
        for sev in SEVERITIES:
            pairs.append((summary['by_severity'][sev.lower()], data['by_severity'][sev], severity_sql.get(sev, 0)))
        for st in STATUSES:
            pairs.append((summary['by_status'][st.lower()], data['by_status'][st], status_sql.get(st, 0)))
        for pr in ('URGENT', 'HIGH', 'MEDIUM', 'LOW'):
            pairs.append((summary['by_priority'][pr.lower()], data['by_priority'][pr], priority_sql.get(pr, 0)))
        pairs.append((summary['resolved'], data['closed'], status_sql.get('CLOSED', 0)))
        pairs.append((summary['unassigned'], data['unassigned'], Issue.objects.filter(assignee__isnull=True).count()))
        return pairs

    def test_CON_01_dashboard_vs_report_vs_raw_sql(self, auth, manager, dataset):
        pairs = self._comparisons(auth, manager)
        agree = sum(1 for dash, report, sql in pairs if dash == report == sql)
        assert 100 * agree / len(pairs) >= 99
        assert agree == len(pairs), [p for p in pairs if not (p[0] == p[1] == p[2])]

    def test_CON_02_csv_row_count_matches_dashboard_total(self, auth, manager, dataset):
        assert len(read_csv(auth(manager).get(CSV_URL))) == auth(manager).get(SUMMARY).json()['total']

    def test_CON_03_csv_severity_and_status_counts_match_dashboard(self, auth, manager, dataset):
        rows = read_csv(auth(manager).get(CSV_URL))
        summary = auth(manager).get(SUMMARY).json()
        for sev in SEVERITIES:
            assert sum(1 for r in rows if r['severity'] == sev) == summary['by_severity'][sev.lower()]
        for st in STATUSES:
            assert sum(1 for r in rows if r['status'] == st) == summary['by_status'][st.lower()]

    def test_CON_04_summary_csv_totals_equal_issue_csv(self, auth, manager, dataset):
        issues = read_csv(auth(manager).get(CSV_URL))
        summary = read_csv(auth(manager).get(CSV_URL, {'report': 'summary'}))
        assert sum(int(r['total']) for r in summary) == len(issues)
        for sev in SEVERITIES:
            assert sum(int(r[sev]) for r in summary) == sum(1 for i in issues if i['severity'] == sev)

    def test_CON_05_per_project_dashboard_matches_filtered_exports(self, auth, manager, dataset, project, other_project):
        for proj in (project, other_project):
            dash = auth(manager).get(SUMMARY, {'project': proj.pk}).json()['total']
            assert len(read_csv(auth(manager).get(CSV_URL, {'project': proj.pk}))) == dash == Issue.objects.filter(project=proj).count()

    def test_CON_06_developer_view_is_consistent_everywhere(self, auth, dev, dataset):
        dash = auth(dev).get(SUMMARY).json()['total']
        assert len(read_csv(auth(dev).get(CSV_URL))) == dash
        assert str(dash) in pdf_text(auth(dev).get(PDF_URL))

    def test_CON_07_fix_rate_and_average_fix_time(self, auth, manager, project, make_issue):
        now = timezone.now()
        for hours in (2, 4, 6):
            issue = make_issue(project, status='CLOSED')
            Issue.objects.filter(pk=issue.pk).update(created_at=now - timedelta(days=1), resolved_at=now - timedelta(days=1) + timedelta(hours=hours))
        make_issue(project, status='OPEN')
        data = quality_data(Issue.objects.all())
        assert data['fix_rate'] == 75.0 and data['avg_fix_hours'] == 4.0

    def test_CON_08_team_fix_rates_add_up(self, auth, manager, dataset):
        data = quality_data(Issue.objects.all())
        assert sum(t['assigned'] for t in data['team']) == Issue.objects.filter(assignee__isnull=False).count()
        assert sum(t['closed'] for t in data['team']) == Issue.objects.filter(assignee__isnull=False, status='CLOSED').count()

    def test_CON_09_empty_data_is_all_zero_not_an_error(self, db):
        data = quality_data(Issue.objects.all())
        assert data['total'] == 0 and data['fix_rate'] == 0.0 and data['avg_fix_hours'] is None and data['team'] == []

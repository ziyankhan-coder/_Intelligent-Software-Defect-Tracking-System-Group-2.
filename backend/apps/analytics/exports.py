"""
Milestone 3 (Week 5) - data behind the CSV export and the PDF quality report.
Owner: Nandhini (Backend Support & QA).

Everything here reads from the same visibility rules as the rest of the API
(`apps.collab.access.visible_issues`), so an export can never contain more than
the user could already see in the issue list.
"""

import csv
import io
from datetime import timedelta

from django.db.models import Avg, Count, DurationField, ExpressionWrapper, F, Q
from django.http import Http404
from rest_framework.exceptions import ValidationError

from apps.collab.access import visible_issues
from apps.collab.models import Project
from apps.issues.listing import IssueExtraFilterBackend
from apps.issues.models import IssuePriority, IssueSeverity, IssueStatus, IssueType

SEVERITIES = [value for value, _ in IssueSeverity.choices]
PRIORITIES = [value for value, _ in IssuePriority.choices]
STATUSES = [value for value, _ in IssueStatus.choices]

# Fields people may filter an export by -> allowed values (None = any integer id)
CHOICE_FILTERS = {
    'status': STATUSES,
    'severity': SEVERITIES,
    'priority': PRIORITIES,
    'type': [value for value, _ in IssueType.choices],
}
ID_FILTERS = ('assignee', 'reporter')

CSV_COLUMNS = [
    'ticket', 'title', 'type', 'status', 'severity', 'priority', 'project', 'module',
    'reporter', 'assignee', 'is_duplicate', 'tags', 'created_at', 'updated_at', 'resolved_at',
]

# A cell starting with one of these can be run as a formula by Excel / Sheets.
_FORMULA_PREFIXES = ('=', '+', '-', '@', '\t', '\r')


def safe_cell(value):
    """Neutralise CSV/Excel formula injection (a bug title like `=HYPERLINK(...)`)."""
    text = '' if value is None else str(value)
    if text.startswith(_FORMULA_PREFIXES):
        return "'" + text
    return text


def _positive_int(name, value):
    try:
        number = int(value)
    except (TypeError, ValueError):
        raise ValidationError({name: 'Must be a whole number.'})
    if number < 1:
        raise ValidationError({name: 'Must be a positive whole number.'})
    return number


def filtered_issues(request):
    """
    Issues visible to the user, narrowed by the query string.
    Supported: project, status, severity, priority, type, assignee, reporter, plus the
    list filters module / created_after / created_before / unassigned / is_duplicate.
    Bad values return 400 instead of silently exporting everything.
    """
    queryset = visible_issues(request.user)
    params = request.query_params

    project_id = params.get('project')
    if project_id:
        project_id = _positive_int('project', project_id)
        if not _project_visible(request.user, project_id):
            raise Http404  # same 404 for "does not exist" and "not yours": no existence leak
        queryset = queryset.filter(project_id=project_id)

    for name, allowed in CHOICE_FILTERS.items():
        value = params.get(name)
        if value:
            value = value.upper()
            if value not in allowed:
                raise ValidationError({name: f'Must be one of: {", ".join(allowed)}.'})
            queryset = queryset.filter(**{'issue_type' if name == 'type' else name: value})

    for name in ID_FILTERS:
        value = params.get(name)
        if value:
            queryset = queryset.filter(**{f'{name}_id': _positive_int(name, value)})

    queryset = IssueExtraFilterBackend().filter_queryset(request, queryset, None)
    return queryset


def _project_visible(user, project_id):
    from apps.issues.permissions import is_admin_or_manager
    projects = Project.objects.all() if is_admin_or_manager(user) else Project.objects.filter(members=user)
    return projects.filter(pk=project_id).exists()


# ----------------------------------------------------------------------- CSV
class _Echo:
    """File-like object that returns what is written, so csv.writer can stream."""

    def write(self, value):
        return value


def issue_rows(queryset):
    """Yield CSV rows one at a time; the database is read in chunks, never all at once."""
    queryset = queryset.select_related('project', 'reporter', 'assignee').order_by('id')
    for issue in queryset.iterator(chunk_size=500):
        yield [
            safe_cell(f'{issue.project.key}-{issue.pk}'),
            safe_cell(issue.title),
            issue.issue_type,
            issue.status,
            issue.severity,
            issue.priority,
            safe_cell(issue.project.name),
            safe_cell(issue.module),
            safe_cell(issue.reporter.username if issue.reporter else ''),
            safe_cell(issue.assignee.username if issue.assignee else ''),
            'yes' if issue.is_duplicate else 'no',
            safe_cell(issue.tags),
            issue.created_at.isoformat(),
            issue.updated_at.isoformat(),
            issue.resolved_at.isoformat() if issue.resolved_at else '',
        ]


def stream_issue_csv(queryset):
    writer = csv.writer(_Echo())
    yield '﻿'  # byte-order mark so Excel reads UTF-8 correctly
    yield writer.writerow(CSV_COLUMNS)
    for row in issue_rows(queryset):
        yield writer.writerow(row)


SUMMARY_COLUMNS = (
    ['project', 'key', 'total', 'open', 'closed', 'fix_rate_percent']
    + SEVERITIES + [f'status_{s.lower()}' for s in STATUSES]
)


def summary_rows(queryset):
    """One row per project: totals, severity counts, status counts and fix rate."""
    stats = {}
    rows = queryset.values('project__id', 'project__name', 'project__key', 'severity', 'status').annotate(n=Count('id'))
    for row in rows:
        entry = stats.setdefault(row['project__id'], {
            'name': row['project__name'], 'key': row['project__key'],
            'severity': dict.fromkeys(SEVERITIES, 0), 'status': dict.fromkeys(STATUSES, 0), 'total': 0,
        })
        entry['severity'][row['severity']] += row['n']
        entry['status'][row['status']] += row['n']
        entry['total'] += row['n']
    for project_id in sorted(stats, key=lambda pid: stats[pid]['key']):
        entry = stats[project_id]
        closed = entry['status'][IssueStatus.CLOSED]
        yield [
            safe_cell(entry['name']), safe_cell(entry['key']), entry['total'], entry['total'] - closed, closed,
            round(100 * closed / entry['total'], 1) if entry['total'] else 0.0,
            *[entry['severity'][s] for s in SEVERITIES],
            *[entry['status'][s] for s in STATUSES],
        ]


def stream_summary_csv(queryset):
    writer = csv.writer(_Echo())
    yield '﻿'
    yield writer.writerow(SUMMARY_COLUMNS)
    for row in summary_rows(queryset):
        yield writer.writerow(row)


# ------------------------------------------------------------ quality metrics
def quality_data(queryset):
    """
    Every number used by the PDF report. The tests compare this dictionary with the
    dashboard endpoint (/bugs/summary/) and with raw SQL, so keep it the single source.
    """
    total = queryset.count()
    by_severity = dict.fromkeys(SEVERITIES, 0)
    by_status = dict.fromkeys(STATUSES, 0)
    by_priority = dict.fromkeys(PRIORITIES, 0)
    for field, bucket in (('severity', by_severity), ('status', by_status), ('priority', by_priority)):
        for row in queryset.values(field).annotate(n=Count('id')):
            bucket[row[field]] = row['n']

    closed = by_status[IssueStatus.CLOSED]
    fix_time = queryset.filter(status=IssueStatus.CLOSED, resolved_at__isnull=False).aggregate(
        avg=Avg(ExpressionWrapper(F('resolved_at') - F('created_at'), output_field=DurationField())))['avg']
    avg_fix_hours = round(fix_time / timedelta(hours=1), 1) if fix_time is not None else None

    team = []
    per_assignee = queryset.filter(assignee__isnull=False).values('assignee__username').annotate(
        assigned=Count('id'), closed=Count('id', filter=Q(status=IssueStatus.CLOSED))).order_by('assignee__username')
    for row in per_assignee:
        team.append({
            'user': row['assignee__username'], 'assigned': row['assigned'], 'closed': row['closed'],
            'fix_rate': round(100 * row['closed'] / row['assigned'], 1) if row['assigned'] else 0.0,
        })

    open_critical = list(
        queryset.filter(severity=IssueSeverity.CRITICAL).exclude(status=IssueStatus.CLOSED)
        .select_related('project', 'assignee').order_by('created_at', 'id')[:10])

    return {
        'total': total,
        'open': total - closed,
        'closed': closed,
        'fix_rate': round(100 * closed / total, 1) if total else 0.0,
        'avg_fix_hours': avg_fix_hours,
        'unassigned': queryset.filter(assignee__isnull=True).count(),
        'reopened': by_status[IssueStatus.REOPENED],
        'by_severity': by_severity,
        'by_status': by_status,
        'by_priority': by_priority,
        'team': team,
        'open_critical': [
            {'ticket': f'{i.project.key}-{i.pk}', 'title': i.title, 'status': i.status,
             'assignee': i.assignee.username if i.assignee else 'Unassigned'}
            for i in open_critical
        ],
        'open_critical_total': queryset.filter(severity=IssueSeverity.CRITICAL).exclude(status=IssueStatus.CLOSED).count(),
    }

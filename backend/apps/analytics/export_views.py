"""
Milestone 3 (Week 5) export endpoints. Owner: Nandhini.

GET /api/v1/analytics/export/csv/   streaming CSV of the filtered bug list (?report=summary for per-project totals)
GET /api/v1/analytics/report/pdf/   Project Quality Report (?project=<id> for one project)
"""

from django.http import HttpResponse, StreamingHttpResponse
from django.utils import timezone
from rest_framework import permissions
from rest_framework.exceptions import ValidationError
from rest_framework.views import APIView

from apps.collab.models import Project

from .exports import filtered_issues, quality_data, stream_issue_csv, stream_summary_csv
from .report_pdf import build_quality_pdf

FILTER_PARAMS = ('project', 'status', 'severity', 'priority', 'type', 'assignee', 'reporter',
                 'module', 'created_after', 'created_before', 'unassigned', 'is_duplicate')


def _stamp():
    return timezone.localtime().strftime('%Y%m%d-%H%M')


def _filters_text(request):
    return ', '.join(f'{k}={request.query_params[k]}' for k in FILTER_PARAMS if request.query_params.get(k))


class IssueCsvExportView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        report = request.query_params.get('report', 'issues')
        if report not in ('issues', 'summary'):
            raise ValidationError({'report': 'Must be "issues" or "summary".'})
        queryset = filtered_issues(request)
        stream = stream_summary_csv(queryset) if report == 'summary' else stream_issue_csv(queryset)
        response = StreamingHttpResponse(stream, content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = f'attachment; filename="bugflow_{report}_{_stamp()}.csv"'
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'no-store'
        return response


class QualityReportPdfView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = filtered_issues(request)  # same rules and filters as the CSV export
        project_id = request.query_params.get('project')
        scope = Project.objects.get(pk=project_id).name if project_id else 'All projects you can access'
        data = quality_data(queryset)
        pdf = build_quality_pdf(data, scope, request.user.get_username(), _filters_text(request))
        response = HttpResponse(pdf, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="bugflow_quality_report_{_stamp()}.pdf"'
        response['X-Content-Type-Options'] = 'nosniff'
        response['Cache-Control'] = 'no-store'
        return response

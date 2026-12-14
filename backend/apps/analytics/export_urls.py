"""Export endpoints, mounted at /api/v1/analytics/ (kept separate from Ziyan's analytics URLs to avoid merge conflicts)."""

from django.urls import path

from . import export_views as v

urlpatterns = [
    path('export/csv/', v.IssueCsvExportView.as_view(), name='analytics_export_csv'),
    path('report/pdf/', v.QualityReportPdfView.as_view(), name='analytics_report_pdf'),
]

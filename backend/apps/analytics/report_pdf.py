"""Project Quality Report as a PDF (ReportLab). Owner: Nandhini, Week 5."""

import io
from xml.sax.saxutils import escape

from django.utils import timezone
from reportlab.graphics.charts.barcharts import VerticalBarChart
from reportlab.graphics.shapes import Drawing
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

INK = colors.HexColor('#1F2937')
ACCENT = colors.HexColor('#2563EB')
LIGHT = colors.HexColor('#EFF3F8')
SEVERITY_ORDER = ['CRITICAL', 'HIGH', 'MEDIUM', 'LOW', 'TRIVIAL']
STATUS_ORDER = ['OPEN', 'TRIAGED', 'IN_PROGRESS', 'CODE_REVIEW', 'QA_TESTING', 'CLOSED', 'REOPENED']


def _label(value):
    return value.replace('_', ' ').title().replace('Qa ', 'QA ')


def _p(text, style):
    return Paragraph(escape(str(text)), style)  # titles come from users: always escape


def _table(rows, widths, header=True):
    table = Table(rows, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ('FONTSIZE', (0, 0), (-1, -1), 9),
        ('TEXTCOLOR', (0, 0), (-1, -1), INK),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('GRID', (0, 0), (-1, -1), 0.25, colors.HexColor('#CBD5E1')),
        ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, LIGHT]),
    ]
    if header:
        style += [('BACKGROUND', (0, 0), (-1, 0), ACCENT), ('TEXTCOLOR', (0, 0), (-1, 0), colors.white),
                  ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold')]
    table.setStyle(TableStyle(style))
    return table


def _severity_chart(by_severity):
    drawing = Drawing(170 * mm, 55 * mm)
    chart = VerticalBarChart()
    chart.x, chart.y, chart.width, chart.height = 12 * mm, 8 * mm, 150 * mm, 42 * mm
    chart.data = [[by_severity.get(s, 0) for s in SEVERITY_ORDER]]
    chart.categoryAxis.categoryNames = [_label(s) for s in SEVERITY_ORDER]
    chart.categoryAxis.labels.fontSize = 8
    chart.valueAxis.labels.fontSize = 8
    chart.valueAxis.valueMin = 0
    chart.valueAxis.valueMax = max(max(chart.data[0]), 1) + max(1, max(chart.data[0]) // 5)
    chart.bars[0].fillColor = ACCENT
    chart.barLabelFormat = '%d'
    chart.barLabels.fontSize = 8
    chart.barLabels.nudge = 6
    drawing.add(chart)
    return drawing


def build_quality_pdf(data, project_name, generated_by, filters_text=''):
    """Return the PDF bytes for the metrics dictionary from `exports.quality_data`."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=16 * mm, bottomMargin=16 * mm,
        title=f'BugFlow Quality Report - {project_name}', author='BugFlow')

    styles = getSampleStyleSheet()
    title = ParagraphStyle('t', parent=styles['Title'], textColor=INK, fontSize=20, alignment=0, spaceAfter=2)
    h2 = ParagraphStyle('h2', parent=styles['Heading2'], textColor=ACCENT, fontSize=13, spaceBefore=10, spaceAfter=4)
    body = ParagraphStyle('b', parent=styles['BodyText'], textColor=INK, fontSize=9)
    small = ParagraphStyle('s', parent=body, textColor=colors.HexColor('#64748B'), fontSize=8)

    story = [
        _p('BugFlow Project Quality Report', title),
        _p(f'Scope: {project_name}', body),
        _p(f'Generated {timezone.localtime().strftime("%d %b %Y, %H:%M")} by {generated_by}'
           + (f' | Filters: {filters_text}' if filters_text else ''), small),
        Spacer(1, 6),
    ]

    avg_fix = f'{data["avg_fix_hours"]} h' if data['avg_fix_hours'] is not None else 'n/a'
    kpis = [
        ['Total issues', 'Open', 'Closed', 'Fix rate', 'Avg fix time', 'Open critical'],
        [data['total'], data['open'], data['closed'], f'{data["fix_rate"]}%', avg_fix, data['open_critical_total']],
    ]
    story += [_table(kpis, [28 * mm] * 6), Spacer(1, 4)]

    story += [_p('Severity distribution', h2), _severity_chart(data['by_severity'])]
    sev_rows = [['Severity', 'Issues', 'Share']] + [
        [_label(s), data['by_severity'].get(s, 0),
         f'{round(100 * data["by_severity"].get(s, 0) / data["total"], 1) if data["total"] else 0}%']
        for s in SEVERITY_ORDER]
    story.append(_table(sev_rows, [50 * mm, 30 * mm, 30 * mm]))

    story.append(_p('Status breakdown', h2))
    status_rows = [['Status', 'Issues']] + [[_label(s), data['by_status'].get(s, 0)] for s in STATUS_ORDER]
    story.append(_table(status_rows, [50 * mm, 30 * mm]))

    story.append(_p('Team fix rate', h2))
    if data['team']:
        team_rows = [['Assignee', 'Assigned', 'Closed', 'Fix rate']] + [
            [_p(t['user'], body), t['assigned'], t['closed'], f'{t["fix_rate"]}%'] for t in data['team']]
        story.append(_table(team_rows, [60 * mm, 30 * mm, 30 * mm, 30 * mm]))
    else:
        story.append(_p('No issues are assigned yet.', body))
    story.append(_p(f'Unassigned issues: {data["unassigned"]}', small))

    story.append(_p('Open critical issues (oldest first, up to 10)', h2))
    if data['open_critical']:
        rows = [['Ticket', 'Title', 'Status', 'Assignee']] + [
            [c['ticket'], _p(c['title'], body), _label(c['status']), _p(c['assignee'], body)]
            for c in data['open_critical']]
        story.append(_table(rows, [24 * mm, 82 * mm, 30 * mm, 34 * mm]))
    else:
        story.append(_p('None. No critical issue is open.', body))

    def footer(canvas, document):
        canvas.saveState()
        canvas.setFont('Helvetica', 8)
        canvas.setFillColor(colors.HexColor('#64748B'))
        canvas.drawString(18 * mm, 9 * mm, 'BugFlow Quality Report')
        canvas.drawRightString(A4[0] - 18 * mm, 9 * mm, f'Page {document.page}')
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()

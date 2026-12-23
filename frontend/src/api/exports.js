import api, { isBackendUnavailableError } from './axios';

function delayBrief(ms = 320) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsvLines(rows) {
  return rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

function escapePdfText(text) {
  return String(text ?? '')
    .replace(/[^\x20-\x7E]/g, '?')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

/**
 * Generates a valid, dependency-free PDF 1.4 Blob containing formatted report lines.
 */
function buildPdfBlob({ title, subtitle, lines = [] }) {
  const contentOps = [];
  let y = 760;

  contentOps.push('BT');
  contentOps.push('/F2 16 Tf');
  contentOps.push(`48 ${y} Td`);
  contentOps.push(`(${escapePdfText(title)}) Tj`);
  y -= 20;

  if (subtitle) {
    contentOps.push('/F1 10 Tf');
    contentOps.push('0 -20 Td');
    contentOps.push(`(${escapePdfText(subtitle)}) Tj`);
    y -= 18;
  }

  contentOps.push('/F1 10 Tf');
  lines.slice(0, 44).forEach((line, index) => {
    const dy = index === 0 ? -22 : -15;
    contentOps.push(`0 ${dy} Td`);
    contentOps.push(`(${escapePdfText(line)}) Tj`);
  });
  contentOps.push('ET');

  const streamContent = contentOps.join('\n');
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n',
    `6 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((obj) => {
    offsets.push(pdf.length);
    pdf += obj;
  });

  const xrefOffset = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  offsets.slice(1).forEach((off) => {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  });
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  return new Blob([pdf], { type: 'application/pdf' });
}

export function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function buildAnalyticsCsvContent({ projectLabel, analytics }) {
  const kpis = analytics?.kpis || {};
  const sev = analytics?.severityDistribution || {};
  const categories = analytics?.categories || [];
  const trend = analytics?.trend30d || [];

  const rows = [
    ['BugFlow Executive Quality Analytics Report'],
    ['Project Scope', projectLabel || 'All Projects'],
    ['Generated At', new Date().toISOString()],
    [],
    ['KPI Summary', 'Value'],
    ['Total Tracked Bugs', kpis.totalDefects ?? 0],
    ['Open & Active', kpis.openDefects ?? 0],
    ['Resolved / Closed', kpis.resolvedDefects ?? 0],
    ['Critical Severity', kpis.criticalCount ?? sev.critical ?? 0],
    ['30-Day Resolution Rate (%)', `${kpis.resolutionRate30d ?? 0}%`],
    ['Mean Time to Resolve (Hours)', `${kpis.avgResolutionHours ?? 0}h`],
    [],
    ['Severity Distribution', 'Count'],
    ['Critical', sev.critical ?? 0],
    ['High', sev.high ?? 0],
    ['Medium', sev.medium ?? 0],
    ['Low', sev.low ?? 0],
    ['Trivial', sev.trivial ?? 0],
    [],
    ['Category / Module', 'Open', 'Resolved', 'Total'],
    ...categories.map((c) => [
      c.category,
      c.open ?? 0,
      c.resolved ?? 0,
      (c.open ?? 0) + (c.resolved ?? 0),
    ]),
    [],
    ['Date', 'Reported', 'Resolved', 'Active Backlog'],
    ...trend.map((pt) => [pt.date, pt.reported ?? 0, pt.resolved ?? 0, pt.netOpen ?? 0]),
  ];

  return `\uFEFF${toCsvLines(rows)}`;
}

function buildAnalyticsPdfLines({ projectLabel, analytics }) {
  const kpis = analytics?.kpis || {};
  const sev = analytics?.severityDistribution || {};
  const categories = analytics?.categories || [];
  const trend = analytics?.trend30d || [];
  const reported30d = trend.reduce((s, d) => s + Number(d.reported || 0), 0);
  const resolved30d = trend.reduce((s, d) => s + Number(d.resolved || 0), 0);

  return [
    `Scope: ${projectLabel || 'All Projects'}   |   Generated: ${new Date().toLocaleString()}`,
    '------------------------------------------------------------------------',
    'EXECUTIVE KPI SUMMARY',
    `  Total Tracked Bugs: ${kpis.totalDefects ?? 0}     Open & Active: ${kpis.openDefects ?? 0}     Resolved: ${kpis.resolvedDefects ?? 0}`,
    `  Critical Severity: ${kpis.criticalCount ?? sev.critical ?? 0}       30d Resolution Rate: ${kpis.resolutionRate30d ?? 0}%    MTTR: ${kpis.avgResolutionHours ?? 0}h`,
    '',
    'BUG SEVERITY DISTRIBUTION',
    `  Critical: ${sev.critical ?? 0}   |   High: ${sev.high ?? 0}   |   Medium: ${sev.medium ?? 0}   |   Low: ${sev.low ?? 0}   |   Trivial: ${sev.trivial ?? 0}`,
    '',
    '30-DAY DEFECT VELOCITY',
    `  30-Day Reported: ${reported30d}   |   30-Day Resolved: ${resolved30d}   |   Ending Active Backlog: ${kpis.openDefects ?? 0}`,
    '',
    'DEFECTS BY CATEGORY / MODULE',
    ...categories.map(
      (c) =>
        `  - ${String(c.category).padEnd(18, ' ')} Open: ${String(c.open ?? 0).padEnd(4, ' ')} Resolved: ${String(c.resolved ?? 0).padEnd(4, ' ')} Total: ${(c.open ?? 0) + (c.resolved ?? 0)}`
    ),
  ];
}

export async function exportAnalyticsCsv({
  isDemoMode = false,
  projectId = 'ALL',
  projectLabel = 'All Projects',
  analytics,
} = {}) {
  const slug = String(projectId || 'all').toLowerCase();
  const filename = `bugflow-analytics-${slug}-${new Date().toISOString().slice(0, 10)}.csv`;

  if (!isDemoMode) {
    try {
      const params = projectId && projectId !== 'ALL' ? { project: projectId } : {};
      const res = await api.get('/bugs/analytics/export/csv/', {
        params,
        responseType: 'blob',
      });
      triggerBlobDownload(res.data, filename);
      return { filename, isMock: false };
    } catch (error) {
      const status = error?.response?.status;
      if (!isBackendUnavailableError(error) && status !== 404 && status !== 501) {
        throw error;
      }
    }
  }

  await delayBrief(350);
  const csv = buildAnalyticsCsvContent({ projectLabel, analytics });
  triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
  return { filename, isMock: true };
}

export async function exportAnalyticsPdf({
  isDemoMode = false,
  projectId = 'ALL',
  projectLabel = 'All Projects',
  analytics,
} = {}) {
  const slug = String(projectId || 'all').toLowerCase();
  const filename = `bugflow-analytics-${slug}-${new Date().toISOString().slice(0, 10)}.pdf`;

  if (!isDemoMode) {
    try {
      const params = projectId && projectId !== 'ALL' ? { project: projectId } : {};
      const res = await api.get('/bugs/analytics/export/pdf/', {
        params,
        responseType: 'blob',
      });
      triggerBlobDownload(res.data, filename);
      return { filename, isMock: false };
    } catch (error) {
      const status = error?.response?.status;
      if (!isBackendUnavailableError(error) && status !== 404 && status !== 501) {
        throw error;
      }
    }
  }

  await delayBrief(450);
  const blob = buildPdfBlob({
    title: 'BugFlow - Executive Quality Analytics Report',
    subtitle: `Project Scope: ${projectLabel || 'All Projects'}`,
    lines: buildAnalyticsPdfLines({ projectLabel, analytics }),
  });
  triggerBlobDownload(blob, filename);
  return { filename, isMock: true };
}

export async function exportIssuesCsv({ isDemoMode = false, params = {}, issues = [] } = {}) {
  const filename = `bugflow-issues-${new Date().toISOString().slice(0, 10)}.csv`;

  if (!isDemoMode) {
    try {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
      );
      const res = await api.get('/bugs/export/csv/', {
        params: cleanParams,
        responseType: 'blob',
      });
      triggerBlobDownload(res.data, filename);
      return { filename, isMock: false };
    } catch (error) {
      const status = error?.response?.status;
      if (!isBackendUnavailableError(error) && status !== 404 && status !== 501) {
        throw error;
      }
    }
  }

  await delayBrief(320);
  const rows = [
    ['Key', 'Title', 'Severity', 'Priority', 'Status', 'Module', 'Assignee', 'Created At'],
    ...issues.map((issue) => {
      const key = issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`;
      const assignee = issue.assignee_detail
        ? `${issue.assignee_detail.first_name || ''} ${issue.assignee_detail.last_name || ''}`.trim() ||
          issue.assignee_detail.username
        : 'Unassigned';
      return [
        key,
        issue.title,
        issue.severity_display || issue.severity,
        issue.priority_display || issue.priority,
        issue.status_display || issue.status,
        issue.module || '—',
        assignee,
        issue.created_at || '',
      ];
    }),
  ];

  const csv = `\uFEFF${toCsvLines(rows)}`;
  triggerBlobDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
  return { filename, isMock: true };
}

export async function exportIssuesPdf({ isDemoMode = false, params = {}, issues = [] } = {}) {
  const filename = `bugflow-issues-${new Date().toISOString().slice(0, 10)}.pdf`;

  if (!isDemoMode) {
    try {
      const cleanParams = Object.fromEntries(
        Object.entries(params).filter(([, v]) => v !== '' && v !== null && v !== undefined)
      );
      const res = await api.get('/bugs/export/pdf/', {
        params: cleanParams,
        responseType: 'blob',
      });
      triggerBlobDownload(res.data, filename);
      return { filename, isMock: false };
    } catch (error) {
      const status = error?.response?.status;
      if (!isBackendUnavailableError(error) && status !== 404 && status !== 501) {
        throw error;
      }
    }
  }

  await delayBrief(420);
  const lines = [
    `Exported Issues: ${issues.length}   |   Generated: ${new Date().toLocaleString()}`,
    '------------------------------------------------------------------------',
    ...issues.slice(0, 36).map((issue) => {
      const key = issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`;
      const sev = issue.severity_display || issue.severity || '';
      const status = issue.status_display || issue.status || '';
      return `${key.padEnd(8, ' ')} [${sev}/${status}] ${String(issue.title || '').slice(0, 62)}`;
    }),
  ];

  const blob = buildPdfBlob({
    title: 'BugFlow - Tracked Defects Export',
    subtitle: 'Filtered Issue Report',
    lines,
  });
  triggerBlobDownload(blob, filename);
  return { filename, isMock: true };
}

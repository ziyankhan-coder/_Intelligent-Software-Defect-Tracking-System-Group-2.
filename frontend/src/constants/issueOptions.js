export const USER_ROLES = [
  { value: 'DEVELOPER', label: 'Developer' },
  { value: 'QA', label: 'QA Tester' },
  { value: 'USER', label: 'User' },
  { value: 'MANAGER', label: 'Project Manager' },
  { value: 'ADMIN', label: 'Admin' },
];

export const ROLE_BADGE_STYLES = {
  ADMIN: 'bg-purple-100 text-purple-800 border-purple-200',
  MANAGER: 'bg-indigo-100 text-indigo-800 border-indigo-200',
  DEVELOPER: 'bg-blue-100 text-blue-800 border-blue-200',
  QA: 'bg-teal-100 text-teal-800 border-teal-200',
  USER: 'bg-amber-100 text-amber-800 border-amber-200',
};

export const ISSUE_STATUSES = [
  { value: 'OPEN', label: 'Open' },
  { value: 'TRIAGED', label: 'Triaged' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'CODE_REVIEW', label: 'Code Review' },
  { value: 'QA_TESTING', label: 'QA Testing' },
  { value: 'CLOSED', label: 'Closed' },
  { value: 'REOPENED', label: 'Reopened' },
];

export const STATUS_BADGE_STYLES = {
  OPEN: 'bg-blue-50 text-blue-700 border-blue-200',
  TRIAGED: 'bg-sky-50 text-sky-700 border-sky-200',
  IN_PROGRESS: 'bg-amber-50 text-amber-700 border-amber-200',
  CODE_REVIEW: 'bg-purple-50 text-purple-700 border-purple-200',
  QA_TESTING: 'bg-cyan-50 text-cyan-700 border-cyan-200',
  CLOSED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  REOPENED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export const ISSUE_SEVERITIES = [
  { value: 'CRITICAL', label: 'Critical' },
  { value: 'HIGH', label: 'High' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'LOW', label: 'Low' },
  { value: 'TRIVIAL', label: 'Trivial' },
];

export const SEVERITY_BADGE_STYLES = {
  CRITICAL: 'bg-red-100 text-red-800 border-red-200',
  HIGH: 'bg-orange-100 text-orange-800 border-orange-200',
  MEDIUM: 'bg-yellow-100 text-yellow-800 border-yellow-200',
  LOW: 'bg-slate-100 text-slate-700 border-slate-200',
  TRIVIAL: 'bg-gray-100 text-gray-600 border-gray-200',
};

export const REPORT_BUG_SEVERITIES = ISSUE_SEVERITIES.filter(
  (s) => s.value !== 'TRIVIAL'
);

export const ISSUE_PRIORITIES = [
  { value: 'URGENT', label: 'Urgent' },
  { value: 'HIGH', label: 'High' },
  { value: 'MEDIUM', label: 'Medium' },
  { value: 'LOW', label: 'Low' },
];

export const PRIORITY_BADGE_STYLES = {
  URGENT: 'bg-red-50 text-red-700 border-red-200',
  HIGH: 'bg-orange-50 text-orange-700 border-orange-200',
  MEDIUM: 'bg-blue-50 text-blue-700 border-blue-200',
  LOW: 'bg-slate-100 text-slate-600 border-slate-200',
};

export const REPORT_BUG_MODULES = [
  { value: 'UI', label: 'UI' },
  { value: 'API', label: 'API' },
  { value: 'DB', label: 'DB' },
  { value: 'Auth', label: 'Auth' },
];

export function formatLabel(options, value, fallback) {
  const match = options.find((opt) => opt.value === value);
  return match ? match.label : fallback || value || '—';
}

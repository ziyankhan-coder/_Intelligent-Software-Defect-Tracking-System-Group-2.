import { memo } from 'react';
import {
  ISSUE_PRIORITIES,
  ISSUE_SEVERITIES,
  ISSUE_STATUSES,
  PRIORITY_BADGE_STYLES,
  ROLE_BADGE_STYLES,
  SEVERITY_BADGE_STYLES,
  STATUS_BADGE_STYLES,
  USER_ROLES,
  formatLabel,
} from '../constants/issueOptions';

const Badge = memo(function Badge({ label, styleClass }) {
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border whitespace-nowrap ${styleClass}`}
    >
      {label}
    </span>
  );
});

export const StatusBadge = memo(function StatusBadge({ status, display }) {
  return (
    <Badge
      label={display || formatLabel(ISSUE_STATUSES, status)}
      styleClass={STATUS_BADGE_STYLES[status] || 'bg-slate-100 text-slate-700 border-slate-200'}
    />
  );
});

export const SeverityBadge = memo(function SeverityBadge({ severity, display }) {
  return (
    <Badge
      label={display || formatLabel(ISSUE_SEVERITIES, severity)}
      styleClass={SEVERITY_BADGE_STYLES[severity] || 'bg-slate-100 text-slate-700 border-slate-200'}
    />
  );
});

export const PriorityBadge = memo(function PriorityBadge({ priority, display }) {
  return (
    <Badge
      label={display || formatLabel(ISSUE_PRIORITIES, priority)}
      styleClass={PRIORITY_BADGE_STYLES[priority] || 'bg-slate-100 text-slate-700 border-slate-200'}
    />
  );
});

export const RoleBadge = memo(function RoleBadge({ role, display }) {
  return (
    <Badge
      label={display || formatLabel(USER_ROLES, role, 'User')}
      styleClass={ROLE_BADGE_STYLES[role] || 'bg-slate-100 text-slate-700 border-slate-200'}
    />
  );
});

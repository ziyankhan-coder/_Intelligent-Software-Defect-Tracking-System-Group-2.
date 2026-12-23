import { memo } from 'react';
import { Inbox } from 'lucide-react';

/**
 * Reusable accessible empty state card for tables, boards, sprints, and charts.
 */
function EmptyState({
  icon: Icon = Inbox,
  title = 'Nothing to display',
  description = '',
  action = null,
  compact = false,
  className = '',
}) {
  return (
    <div
      role="status"
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 text-center ${
        compact ? 'px-4 py-7' : 'px-6 py-12'
      } ${className}`}
    >
      <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </div>
      <p className="mt-3 text-sm font-semibold text-slate-800">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-xs leading-relaxed text-slate-500">{description}</p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export default memo(EmptyState);

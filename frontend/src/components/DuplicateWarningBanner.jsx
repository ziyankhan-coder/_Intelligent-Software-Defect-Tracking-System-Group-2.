import { Link } from 'react-router-dom';
import { AlertTriangle, Check, ExternalLink, Link2Off, Sparkles, X } from 'lucide-react';
import { StatusBadge } from './Badges';

function formatTicketKey(issue) {
  return issue?.project_key ? `${issue.project_key}-${issue.id}` : `#${issue?.id}`;
}

/**
 * Duplicate Bug Warning Banner (Milestone 2 - Feature 7)
 * Supports both:
 *  - Confirmed duplicate banner (when issue.is_duplicate is true)
 *  - Potential duplicate detection banner (during bug creation or triage)
 */
export default function DuplicateWarningBanner({
  confirmedDuplicateOf = null,
  confirmedTitle = '',
  matches = [],
  onMarkDuplicate = null,
  onUnmarkDuplicate = null,
  onDismiss = null,
  saving = false,
}) {
  if (confirmedDuplicateOf) {
    return (
      <div
        role="alert"
        className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-900 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
          <div>
            <p className="font-semibold text-rose-950">
              Duplicate Bug Warning: Linked to Master Issue #{confirmedDuplicateOf}
            </p>
            <p className="mt-0.5 text-xs text-rose-800">
              {confirmedTitle
                ? `This ticket has been marked as a duplicate of "${confirmedTitle}".`
                : 'This ticket has been marked as a duplicate of an existing bug.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={`/issues/${confirmedDuplicateOf}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          >
            <span>View Master #{confirmedDuplicateOf}</span>
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          {onUnmarkDuplicate && (
            <button
              type="button"
              disabled={saving}
              onClick={onUnmarkDuplicate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-rose-100/80 px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-200 disabled:opacity-60"
            >
              <Link2Off className="h-3.5 w-3.5" />
              <span>Unmark Duplicate</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!matches || matches.length === 0) return null;

  return (
    <div
      role="alert"
      className="rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-sm text-amber-950 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-semibold text-amber-950">
                Potential Duplicate Bug{matches.length > 1 ? 's' : ''} Detected
              </p>
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                <Sparkles className="h-3 w-3" />
                Similarity Check
              </span>
            </div>
            <p className="mt-0.5 text-xs text-amber-800">
              Review these existing issues before filing or triaging to avoid duplicate tickets:
            </p>
          </div>
        </div>
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss duplicate warning"
            className="rounded-lg p-1 text-amber-700 hover:bg-amber-100 hover:text-amber-950"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="mt-3 space-y-2">
        {matches.map(({ issue, similarityPct }) => (
          <div
            key={issue.id}
            className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-white px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-semibold text-slate-700">
                  {formatTicketKey(issue)}
                </span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  {similarityPct}% match
                </span>
                <StatusBadge status={issue.status} display={issue.status_display} />
              </div>
              <p className="mt-1 truncate text-xs font-medium text-slate-900">
                {issue.title}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={`/issues/${issue.id}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <span>Inspect</span>
                <ExternalLink className="h-3 w-3" />
              </Link>
              {onMarkDuplicate && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => onMarkDuplicate(issue)}
                  className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
                >
                  <Check className="h-3 w-3" />
                  <span>Mark Duplicate</span>
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

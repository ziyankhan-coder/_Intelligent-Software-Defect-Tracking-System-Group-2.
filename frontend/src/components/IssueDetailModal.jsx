import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, X } from 'lucide-react';
import { extractApiError } from '../api/axios';
import { getIssueById } from '../api/issues';
import { PriorityBadge, SeverityBadge, StatusBadge } from './Badges';

function formatPerson(detail) {
  if (!detail) return 'Unassigned';
  const full = `${detail.first_name || ''} ${detail.last_name || ''}`.trim();
  return full ? `${full} (@${detail.username})` : detail.username;
}

function formatDateTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function IssueDetailModal({ issueSummary, isDemoMode, onClose }) {
  const [issue, setIssue] = useState(issueSummary);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!issueSummary?.id) return;
    let active = true;

    async function fetchDetail() {
      setLoading(true);
      setError('');
      try {
        const res = await getIssueById({ isDemoMode, id: issueSummary.id });
        if (active && res.data) {
          setIssue(res.data);
        }
      } catch (err) {
        if (active) {
          const parsed = extractApiError(err, 'Unable to load full issue details.');
          setError(parsed.message);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    fetchDetail();
    return () => {
      active = false;
    };
  }, [issueSummary, isDemoMode]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  if (!issueSummary) return null;

  const ticketKey = issue?.project_key
    ? `${issue.project_key}-${issue.id}`
    : `#${issue?.id}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="issue-modal-title"
    >
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div className="relative z-10 max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Modal Header */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-4 border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {ticketKey}
              </span>
              {issue?.project_name && (
                <span className="text-xs font-medium text-slate-500">
                  {issue.project_name}
                </span>
              )}
            </div>
            <h2
              id="issue-modal-title"
              className="mt-1.5 text-lg font-bold text-slate-900"
            >
              {issue?.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Close issue details"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="space-y-6 px-6 py-5">
          {error && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {error} Showing available summary fields.
            </div>
          )}

          {/* Badges Row */}
          <div className="flex flex-wrap items-center gap-2.5">
            <StatusBadge status={issue?.status} display={issue?.status_display} />
            <SeverityBadge severity={issue?.severity} display={issue?.severity_display} />
            <PriorityBadge priority={issue?.priority} display={issue?.priority_display} />
            {issue?.module && (
              <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                Module: {issue.module}
              </span>
            )}
          </div>

          {/* Metadata Grid */}
          <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs sm:grid-cols-2">
            <div>
              <p className="font-medium text-slate-500">Reporter</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {issue?.reporter_detail ? formatPerson(issue.reporter_detail) : '—'}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Assignee</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {formatPerson(issue?.assignee_detail)}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Created Date</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {formatDateTime(issue?.created_at)}
              </p>
            </div>
            <div>
              <p className="font-medium text-slate-500">Last Updated</p>
              <p className="mt-0.5 font-semibold text-slate-900">
                {formatDateTime(issue?.updated_at)}
              </p>
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Description
            </h3>
            {loading && !issue?.description ? (
              <div className="mt-2 h-16 animate-pulse rounded-lg bg-slate-100" />
            ) : (
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-slate-700">
                {issue?.description || 'No description provided.'}
              </p>
            )}
          </div>

          {/* Reproduction Steps */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Reproduction Steps
            </h3>
            {loading && !issue?.reproduction_steps ? (
              <div className="mt-2 h-16 animate-pulse rounded-lg bg-slate-100" />
            ) : (
              <div className="mt-2 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-sm whitespace-pre-line text-slate-700">
                {issue?.reproduction_steps || 'No reproduction steps provided.'}
              </div>
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-6 py-3.5">
          <Link
            to={`/issues/${issue?.id || issueSummary.id}`}
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <span>Open Full Bug Page</span>
            <ExternalLink className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  GitPullRequestClosed,
  GitPullRequestDraft,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import { getIssueGitHubStatus } from '../api/github';

const PR_STATE_CONFIG = {
  OPEN: {
    label: 'Open',
    icon: GitPullRequest,
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  MERGED: {
    label: 'Merged',
    icon: GitMerge,
    className: 'border-purple-200 bg-purple-50 text-purple-700',
  },
  DRAFT: {
    label: 'Draft',
    icon: GitPullRequestDraft,
    className: 'border-slate-200 bg-slate-100 text-slate-700',
  },
  CLOSED: {
    label: 'Closed',
    icon: GitPullRequestClosed,
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

const CHECKS_CONFIG = {
  PASSING: {
    label: 'Checks Passed',
    icon: CheckCircle2,
    className: 'border-emerald-200 bg-emerald-50/70 text-emerald-700',
  },
  FAILING: {
    label: 'Checks Failing',
    icon: XCircle,
    className: 'border-red-200 bg-red-50 text-red-700',
  },
  PENDING: {
    label: 'Checks Pending',
    icon: Clock,
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
};

const REVIEW_CONFIG = {
  APPROVED: {
    label: 'Approved',
    icon: ShieldCheck,
    className: 'border-teal-200 bg-teal-50 text-teal-700',
  },
  CHANGES_REQUESTED: {
    label: 'Changes Requested',
    icon: AlertTriangle,
    className: 'border-orange-200 bg-orange-50 text-orange-700',
  },
  REVIEW_PENDING: {
    label: 'Review Pending',
    icon: Clock,
    className: 'border-slate-200 bg-slate-50 text-slate-600',
  },
};

function formatShortDateTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelativeTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  const diffMs = Date.now() - date.getTime();
  if (Number.isNaN(diffMs)) return '—';

  const diffSec = Math.floor(diffMs / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function StatusPill({ config, fallbackLabel }) {
  const Icon = config?.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
        config?.className || 'border-slate-200 bg-slate-100 text-slate-700'
      }`}
    >
      {Icon && <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />}
      <span>{config?.label || fallbackLabel}</span>
    </span>
  );
}

/**
 * Displays linked GitHub Pull Requests (with PR state, CI checks, and review
 * status badges) and Commits for a specific bug ticket.
 *
 * @param {Object} props
 * @param {number|string} props.issueId - Numeric bug ID used to fetch linked GitHub items.
 * @param {string} [props.ticketKey] - Formatted key (e.g., "BF-101") shown in helper hints.
 * @param {boolean} [props.isDemoMode=false] - Uses standalone mock data when true.
 * @param {string} [props.className=''] - Optional extra card classes.
 */
export default function BugGitHubStatus({
  issueId,
  ticketKey = '',
  isDemoMode = false,
  className = '',
}) {
  const [githubData, setGithubData] = useState({
    repository: '',
    pullRequests: [],
    commits: [],
  });
  const [loading, setLoading] = useState(true);
  const [isMockFallback, setIsMockFallback] = useState(Boolean(isDemoMode));
  const [error, setError] = useState('');
  const [copiedSha, setCopiedSha] = useState('');

  const loadGitHubStatus = useCallback(async () => {
    if (!issueId) return;
    setLoading(true);
    setError('');
    try {
      const res = await getIssueGitHubStatus({ isDemoMode, issueId });
      setGithubData(
        res.data || { repository: '', pullRequests: [], commits: [] }
      );
      setIsMockFallback(Boolean(res.isMock));
    } catch (err) {
      const parsed = extractApiError(
        err,
        'Failed to load linked GitHub commits and pull requests.'
      );
      setError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, issueId]);

  useEffect(() => {
    loadGitHubStatus();
  }, [loadGitHubStatus]);

  const handleCopySha = async (sha) => {
    if (!sha || !navigator?.clipboard?.writeText) return;
    try {
      await navigator.clipboard.writeText(sha);
      setCopiedSha(sha);
      setTimeout(() => {
        setCopiedSha((current) => (current === sha ? '' : current));
      }, 1800);
    } catch {
      // Clipboard write unavailable in restricted browser context
    }
  };

  const { repository, pullRequests, commits } = githubData;
  const isEmpty = pullRequests.length === 0 && commits.length === 0;
  const displayKey = ticketKey || `#${issueId}`;

  return (
    <section
      aria-label="GitHub Integration — linked commits and pull requests"
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
            <GitBranch className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-slate-900">
                GitHub Integration
              </h2>
              {!loading && !error && repository && (
                <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 truncate max-w-[240px]">
                  {repository}
                </span>
              )}
              {!loading && !error && isMockFallback && (
                <span
                  title="Backend GitHub sync endpoint unavailable; displaying mock data"
                  className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800"
                >
                  Mock Fallback
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Linked pull requests, CI check statuses, and commits referencing{' '}
              <span className="font-mono font-semibold text-slate-700">
                {displayKey}
              </span>
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loading && !error && !isEmpty && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600">
              <span className="rounded-full bg-slate-100 px-2.5 py-1">
                {pullRequests.length}{' '}
                {pullRequests.length === 1 ? 'PR' : 'PRs'}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-1">
                {commits.length}{' '}
                {commits.length === 1 ? 'Commit' : 'Commits'}
              </span>
            </div>
          )}
          <button
            type="button"
            onClick={loadGitHubStatus}
            disabled={loading}
            aria-label="Sync GitHub links"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {/* Body States */}
      <div className="mt-4">
        {loading ? (
          <div
            role="status"
            aria-busy="true"
            aria-label="Loading GitHub activity"
            className="space-y-3"
          >
            <div className="h-20 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-14 animate-pulse rounded-xl bg-slate-100" />
          </div>
        ) : error ? (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-start gap-2">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={loadGitHubStatus}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-800 hover:bg-red-50"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : isEmpty ? (
          <div
            role="status"
            className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-5 py-7 text-center"
          >
            <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-400">
              <GitPullRequest className="h-4 w-4" aria-hidden="true" />
            </div>
            <p className="mt-2.5 text-sm font-semibold text-slate-800">
              No GitHub commits or pull requests linked yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Include{' '}
              <code className="rounded bg-slate-200/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-800">
                {displayKey}
              </code>{' '}
              in a commit message, branch name, or pull request title to link it automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Pull Requests */}
            {pullRequests.length > 0 && (
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <GitPullRequest className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Pull Requests ({pullRequests.length})</span>
                </h3>
                <ul className="space-y-3">
                  {pullRequests.map((pr) => {
                    const prConfig = PR_STATE_CONFIG[pr.state] || PR_STATE_CONFIG.OPEN;
                    const checksConfig =
                      CHECKS_CONFIG[pr.checksStatus] || CHECKS_CONFIG.PENDING;
                    const reviewConfig =
                      REVIEW_CONFIG[pr.reviewStatus] || REVIEW_CONFIG.REVIEW_PENDING;

                    return (
                      <li
                        key={pr.id || pr.number}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 transition-colors hover:border-slate-300"
                      >
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusPill config={prConfig} fallbackLabel={pr.state} />
                              <StatusPill
                                config={checksConfig}
                                fallbackLabel={pr.checksStatus}
                              />
                              <StatusPill
                                config={reviewConfig}
                                fallbackLabel={pr.reviewStatus}
                              />
                            </div>

                            <a
                              href={pr.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              aria-label={`Pull Request #${pr.number}: ${pr.title} (opens in new tab)`}
                              className="mt-2.5 inline-flex items-start gap-1.5 text-sm font-semibold text-slate-900 hover:text-blue-600"
                            >
                              <span className="font-mono text-xs text-slate-500 mt-0.5">
                                #{pr.number}
                              </span>
                              <span className="break-words">{pr.title}</span>
                              <ExternalLink
                                className="mt-1 h-3.5 w-3.5 shrink-0 text-slate-400"
                                aria-hidden="true"
                              />
                            </a>

                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                              {pr.sourceBranch && (
                                <span className="inline-flex items-center gap-1 rounded bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 border border-slate-200 max-w-full truncate">
                                  <GitBranch
                                    className="h-3 w-3 shrink-0 text-slate-400"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">
                                    {pr.sourceBranch} &rarr; {pr.targetBranch}
                                  </span>
                                </span>
                              )}
                              <span>
                                by <strong className="text-slate-700">@{pr.author}</strong>
                              </span>
                              <span title={formatShortDateTime(pr.updatedAt)}>
                                Updated {formatRelativeTime(pr.updatedAt)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Linked Commits */}
            {commits.length > 0 && (
              <div>
                <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <GitCommitHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Linked Commits ({commits.length})</span>
                </h3>
                <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                  {commits.map((commit) => {
                    const isCopied = copiedSha === commit.sha;
                    return (
                      <li
                        key={commit.sha || commit.shortSha}
                        className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 flex-1">
                          <a
                            href={commit.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Commit ${commit.shortSha}: ${commit.message} (opens in new tab)`}
                            className="inline-flex items-start gap-1.5 text-xs font-semibold text-slate-900 hover:text-blue-600"
                          >
                            <span className="break-words">{commit.message}</span>
                            <ExternalLink
                              className="mt-0.5 h-3 w-3 shrink-0 text-slate-400"
                              aria-hidden="true"
                            />
                          </a>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                            <span>
                              <strong className="font-medium text-slate-700">
                                {commit.author}
                              </strong>
                              {commit.authorUsername && ` (@${commit.authorUsername})`}
                            </span>
                            {commit.branch && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600">
                                {commit.branch}
                              </span>
                            )}
                            <span title={formatShortDateTime(commit.committedAt)}>
                              {formatRelativeTime(commit.committedAt)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <a
                            href={commit.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"
                          >
                            {commit.shortSha}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopySha(commit.sha)}
                            aria-label={`Copy full commit SHA ${commit.shortSha}`}
                            title="Copy commit SHA"
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                          >
                            {isCopied ? (
                              <>
                                <Check
                                  className="h-3 w-3 text-emerald-600"
                                  aria-hidden="true"
                                />
                                <span className="text-emerald-700">Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" aria-hidden="true" />
                                <span className="sr-only">Copy SHA</span>
                              </>
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Eye, PlusCircle, RefreshCw, Search, X } from 'lucide-react';
import { extractApiError } from '../api/axios';
import { getIssues } from '../api/issues';
import { PriorityBadge, SeverityBadge, StatusBadge } from '../components/Badges';
import DataModeBanner from '../components/DataModeBanner';
import IssueDetailModal from '../components/IssueDetailModal';
import { ISSUE_SEVERITIES, ISSUE_STATUSES } from '../constants/issueOptions';
import { useAuth } from '../context/AuthContext';

function formatAssignee(issue) {
  const detail = issue.assignee_detail;
  if (!detail) return 'Unassigned';
  const full = `${detail.first_name || ''} ${detail.last_name || ''}`.trim();
  return full || detail.username || 'Assigned';
}

function formatDate(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTicketKey(issue) {
  return issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`;
}

export default function IssuesPage() {
  const { isDemoMode } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') || '';
  const statusFilter = searchParams.get('status') || '';
  const severityFilter = searchParams.get('severity') || '';
  const page = Math.max(1, Number(searchParams.get('page')) || 1);

  const [searchInput, setSearchInput] = useState(urlSearch);

  const [issues, setIssues] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedIssue, setSelectedIssue] = useState(null);

  useEffect(() => {
    setSearchInput(urlSearch);
  }, [urlSearch]);

  const updateQueryParams = useCallback(
    (updates) => {
      const next = new URLSearchParams(searchParams);
      Object.entries(updates).forEach(([key, value]) => {
        if (value === '' || value === null || value === undefined || (key === 'page' && Number(value) <= 1)) {
          next.delete(key);
        } else {
          next.set(key, String(value));
        }
      });
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams]
  );

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === urlSearch) return undefined;
    const timer = setTimeout(() => {
      updateQueryParams({ search: trimmed, page: 1 });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, urlSearch, updateQueryParams]);

  const loadIssues = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const result = await getIssues({
        isDemoMode,
        params: {
          page,
          page_size: 10,
          search: urlSearch,
          status: statusFilter,
          severity: severityFilter,
        },
      });
      setIssues(result.data?.results || []);
      setTotalCount(result.data?.count ?? 0);
      setHasNext(Boolean(result.data?.next));
      setHasPrev(Boolean(result.data?.previous));
      setIsMockData(Boolean(result.isMock));
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to fetch issues.');
      setError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode, page, urlSearch, statusFilter, severityFilter]);

  useEffect(() => {
    loadIssues();
  }, [loadIssues]);

  const clearFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  const hasActiveFilters = Boolean(searchInput || statusFilter || severityFilter);

  return (
    <div className="space-y-6">
      <DataModeBanner visible={isMockData} />

      {/* Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Issues</h1>
          <p className="mt-1 text-sm text-slate-600">
            Search, filter, and track software defects across your projects.
          </p>
        </div>
        <Link
          to="/report-bug"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Report New Bug</span>
        </Link>
      </div>

      {/* Filters Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
          {/* Search Bar */}
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by ticket key (e.g. BF-101), title, module, or assignee..."
              aria-label="Search issues"
              className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
          </div>

          {/* Status Filter */}
          <div className="md:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) => {
                updateQueryParams({ status: e.target.value, page: 1 });
              }}
              aria-label="Filter by status"
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All Statuses</option>
              {ISSUE_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {/* Severity Filter */}
          <div className="md:col-span-3 flex gap-2">
            <select
              value={severityFilter}
              onChange={(e) => {
                updateQueryParams({ severity: e.target.value, page: 1 });
              }}
              aria-label="Filter by severity"
              className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100"
            >
              <option value="">All Severities</option>
              {ISSUE_SEVERITIES.map((sev) => (
                <option key={sev.value} value={sev.value}>
                  {sev.label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                title="Clear filters"
                className="inline-flex shrink-0 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadIssues}
            className="inline-flex items-center gap-1.5 self-start rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100 sm:self-auto"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Responsive Issues Table & Mobile Cards */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {/* Mobile Card View */}
        <div className="divide-y divide-slate-100 md:hidden">
          {loading ? (
            Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="space-y-2 p-4">
                <div className="h-4 w-24 animate-pulse rounded bg-slate-100" />
                <div className="h-5 w-full animate-pulse rounded bg-slate-100" />
                <div className="h-4 w-2/3 animate-pulse rounded bg-slate-100" />
              </div>
            ))
          ) : issues.length === 0 ? (
            <div className="px-4 py-12 text-center text-slate-500">
              <p className="font-medium text-slate-700">No matching issues found</p>
              <p className="mt-1 text-xs text-slate-500">
                {hasActiveFilters
                  ? 'Try adjusting your search query or filters.'
                  : 'Report a new bug to get started.'}
              </p>
            </div>
          ) : (
            issues.map((issue) => (
              <div key={issue.id} className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <Link
                      to={`/issues/${issue.id}`}
                      className="font-mono text-xs font-semibold text-blue-600 hover:underline"
                    >
                      {formatTicketKey(issue)}
                    </Link>
                    <h3 className="mt-0.5 text-sm font-semibold text-slate-900">
                      <Link to={`/issues/${issue.id}`} className="hover:text-blue-600">
                        {issue.title}
                      </Link>
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedIssue(issue)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>View</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <SeverityBadge
                    severity={issue.severity}
                    display={issue.severity_display}
                  />
                  <PriorityBadge
                    priority={issue.priority}
                    display={issue.priority_display}
                  />
                  <StatusBadge status={issue.status} display={issue.status_display} />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>Module: {issue.module || '—'}</span>
                  <span>Assignee: {formatAssignee(issue)}</span>
                  <span>{formatDate(issue.created_at)}</span>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table View */}
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Bug ID</th>
                <th className="px-5 py-3.5">Title</th>
                <th className="px-5 py-3.5">Module</th>
                <th className="px-5 py-3.5">Severity</th>
                <th className="px-5 py-3.5">Priority</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Assignee</th>
                <th className="px-5 py-3.5">Created Date</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {loading ? (
                Array.from({ length: 5 }).map((_, idx) => (
                  <tr key={idx}>
                    <td colSpan={9} className="px-5 py-4">
                      <div className="h-6 animate-pulse rounded bg-slate-100" />
                    </td>
                  </tr>
                ))
              ) : issues.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-5 py-14 text-center text-slate-500">
                    <p className="font-medium text-slate-700">No matching issues found</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {hasActiveFilters
                        ? 'Try adjusting your search query or filters.'
                        : 'Report a new bug to get started.'}
                    </p>
                  </td>
                </tr>
              ) : (
                issues.map((issue) => (
                  <tr key={issue.id} className="transition-colors hover:bg-slate-50/80">
                    <td className="whitespace-nowrap px-5 py-4 font-mono text-xs font-semibold text-slate-600">
                      <Link to={`/issues/${issue.id}`} className="text-blue-600 hover:underline">
                        {formatTicketKey(issue)}
                      </Link>
                    </td>
                    <td className="px-5 py-4 min-w-[220px]">
                      <Link
                        to={`/issues/${issue.id}`}
                        className="text-left font-medium text-slate-900 hover:text-blue-600"
                      >
                        {issue.title}
                      </Link>
                      {issue.project_name && (
                        <p className="mt-0.5 text-xs text-slate-500">{issue.project_name}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs font-medium text-slate-600">
                      {issue.module || '—'}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <SeverityBadge
                        severity={issue.severity}
                        display={issue.severity_display}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <PriorityBadge
                        priority={issue.priority}
                        display={issue.priority_display}
                      />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <StatusBadge status={issue.status} display={issue.status_display} />
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs font-medium text-slate-700">
                      {formatAssignee(issue)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-xs text-slate-500">
                      {formatDate(issue.created_at)}
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setSelectedIssue(issue)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Footer */}
        <div className="flex flex-col gap-3 border-t border-slate-200 bg-slate-50/60 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-slate-600">
            Showing <span className="font-semibold text-slate-900">{issues.length}</span> of{' '}
            <span className="font-semibold text-slate-900">{totalCount}</span> issue
            {totalCount === 1 ? '' : 's'}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!hasPrev || loading}
              onClick={() => updateQueryParams({ page: Math.max(1, page - 1) })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Previous</span>
            </button>
            <span className="px-2 text-xs font-medium text-slate-700">Page {page}</span>
            <button
              type="button"
              disabled={!hasNext || loading}
              onClick={() => updateQueryParams({ page: page + 1 })}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span>Next</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {selectedIssue && (
        <IssueDetailModal
          issueSummary={selectedIssue}
          isDemoMode={isDemoMode}
          onClose={() => setSelectedIssue(null)}
        />
      )}
    </div>
  );
}

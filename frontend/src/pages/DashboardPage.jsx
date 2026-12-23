import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  Bug,
  CheckCircle2,
  Clock,
  FolderOpen,
  PlusCircle,
  RefreshCw,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import { getDashboardSummary, getIssues } from '../api/issues';
import { SeverityBadge, StatusBadge } from '../components/Badges';
import DataModeBanner from '../components/DataModeBanner';
import EmptyState from '../components/EmptyState';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const SUMMARY_CARDS = [
  {
    key: 'total',
    label: 'Total Bugs',
    to: '/issues',
    icon: Bug,
    iconBg: 'bg-slate-100 text-slate-700',
    accent: 'border-slate-200',
  },
  {
    key: 'open',
    label: 'Open Bugs',
    to: '/issues?status=OPEN',
    icon: FolderOpen,
    iconBg: 'bg-blue-50 text-blue-600',
    accent: 'border-blue-100',
  },
  {
    key: 'in_progress',
    label: 'In Progress Bugs',
    to: '/issues?status=IN_PROGRESS',
    icon: Clock,
    iconBg: 'bg-amber-50 text-amber-600',
    accent: 'border-amber-100',
  },
  {
    key: 'critical',
    label: 'Critical Bugs',
    to: '/issues?severity=CRITICAL',
    icon: AlertOctagon,
    iconBg: 'bg-red-50 text-red-600',
    accent: 'border-red-100',
  },
  {
    key: 'resolved',
    label: 'Resolved Bugs',
    to: '/issues?status=CLOSED',
    icon: CheckCircle2,
    iconBg: 'bg-emerald-50 text-emerald-600',
    accent: 'border-emerald-100',
  },
];

function formatDate(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export default function DashboardPage() {
  const { isDemoMode } = useAuth();
  const toast = useToast();
  const [summary, setSummary] = useState(null);
  const [recentIssues, setRecentIssues] = useState([]);
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(
    async ({ showFeedback = false } = {}) => {
      setLoading(true);
      setError('');
      try {
        const [summaryRes, issuesRes] = await Promise.all([
          getDashboardSummary({ isDemoMode }),
          getIssues({ isDemoMode, params: { page: 1, page_size: 5 } }),
        ]);
        setSummary(summaryRes.data);
        setRecentIssues(issuesRes.data?.results || []);
        setIsMockData(Boolean(summaryRes.isMock || issuesRes.isMock));
        if (showFeedback) {
          toast.success('Dashboard metrics refreshed.');
        }
      } catch (err) {
        const parsed = extractApiError(err, 'Failed to load dashboard summary.');
        setError(parsed.message);
        if (showFeedback) {
          toast.error(parsed.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [isDemoMode, toast]
  );

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const severityBreakdown = useMemo(
    () => [
      { label: 'Critical', count: summary?.by_severity?.critical ?? 0, bar: 'bg-red-500' },
      { label: 'High', count: summary?.by_severity?.high ?? 0, bar: 'bg-orange-500' },
      { label: 'Medium', count: summary?.by_severity?.medium ?? 0, bar: 'bg-yellow-500' },
      { label: 'Low', count: summary?.by_severity?.low ?? 0, bar: 'bg-slate-400' },
      { label: 'Trivial', count: summary?.by_severity?.trivial ?? 0, bar: 'bg-gray-300' },
    ],
    [summary]
  );

  const totalCount = summary?.total || 0;

  return (
    <div className="space-y-6">
      <DataModeBanner visible={isMockData} className="" />

      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Dashboard</h1>
          <p className="mt-1 text-sm text-slate-600">
            Overview of defect counts, active workload, and recent reports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => loadDashboard({ showFeedback: true })}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <Link
            to="/report-bug"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Report New Bug</span>
          </Link>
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
            onClick={() => loadDashboard({ showFeedback: true })}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {SUMMARY_CARDS.map(({ key, label, to, icon: Icon, iconBg, accent }) => (
          <Link
            key={key}
            to={to}
            className={`group rounded-xl border ${accent} bg-white p-5 shadow-sm transition-colors hover:border-blue-300`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600 group-hover:text-slate-900">
                {label}
              </span>
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg ${iconBg}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3">
              {loading ? (
                <div className="h-8 w-16 animate-pulse rounded bg-slate-200" />
              ) : (
                <p className="text-3xl font-bold tracking-tight text-slate-900">
                  {summary?.[key] ?? 0}
                </p>
              )}
            </div>
          </Link>
        ))}
      </div>

      {/* Breakdown & Recent Issues */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Severity Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="text-base font-semibold text-slate-900">Severity Distribution</h2>
          <p className="mt-1 text-xs text-slate-500">
            Breakdown of tracked defects by impact level
          </p>

          {loading ? (
            <div className="mt-5 space-y-4" role="status" aria-busy="true">
              {[1, 2, 3, 4, 5].map((item) => (
                <div key={item} className="space-y-1.5">
                  <div className="h-3 w-full animate-pulse rounded bg-slate-100" />
                  <div className="h-2 w-full animate-pulse rounded-full bg-slate-100" />
                </div>
              ))}
            </div>
          ) : totalCount === 0 ? (
            <div className="mt-5">
              <EmptyState
                compact
                icon={Bug}
                title="No defects tracked"
                description="Severity bars will populate once issues are reported."
              />
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              {severityBreakdown.map((item) => {
                const pct = totalCount > 0 ? Math.round((item.count / totalCount) * 100) : 0;
                return (
                  <div key={item.label}>
                    <div className="mb-1.5 flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{item.label}</span>
                      <span className="font-semibold text-slate-900">
                        {item.count} <span className="font-normal text-slate-400">({pct}%)</span>
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full rounded-full transition-all ${item.bar}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Issues */}
        <div className="rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Recent Issues</h2>
              <p className="text-xs text-slate-500">Latest bugs reported across projects</p>
            </div>
            <Link
              to="/issues"
              className="text-sm font-semibold text-blue-600 hover:text-blue-700"
            >
              View all issues &rarr;
            </Link>
          </div>

          {loading ? (
            <div className="space-y-3 p-6" role="status" aria-busy="true">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-10 animate-pulse rounded-lg bg-slate-100" />
              ))}
            </div>
          ) : recentIssues.length === 0 ? (
            <div className="p-6">
              <EmptyState
                icon={Bug}
                title="No issues found yet"
                description="Report your first bug to populate the dashboard workload."
                action={
                  <Link
                    to="/report-bug"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                  >
                    <PlusCircle className="h-3.5 w-3.5" />
                    <span>Report New Bug</span>
                  </Link>
                }
              />
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-3">Key</th>
                    <th className="px-6 py-3">Title</th>
                    <th className="px-6 py-3">Severity</th>
                    <th className="px-6 py-3">Status</th>
                    <th className="px-6 py-3">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentIssues.map((issue) => (
                    <tr key={issue.id} className="hover:bg-slate-50/80">
                      <td className="whitespace-nowrap px-6 py-3.5 font-mono text-xs font-semibold text-slate-600">
                        <Link to={`/issues/${issue.id}`} className="text-blue-600 hover:underline">
                          {issue.project_key ? `${issue.project_key}-${issue.id}` : `#${issue.id}`}
                        </Link>
                      </td>
                      <td className="px-6 py-3.5">
                        <Link
                          to={`/issues/${issue.id}`}
                          className="font-medium text-slate-900 line-clamp-1 hover:text-blue-600"
                        >
                          {issue.title}
                        </Link>
                        {issue.module && (
                          <p className="text-xs text-slate-500">{issue.module}</p>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-6 py-3.5">
                        <SeverityBadge
                          severity={issue.severity}
                          display={issue.severity_display}
                        />
                      </td>
                      <td className="whitespace-nowrap px-6 py-3.5">
                        <StatusBadge status={issue.status} display={issue.status_display} />
                      </td>
                      <td className="whitespace-nowrap px-6 py-3.5 text-xs text-slate-500">
                        {formatDate(issue.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

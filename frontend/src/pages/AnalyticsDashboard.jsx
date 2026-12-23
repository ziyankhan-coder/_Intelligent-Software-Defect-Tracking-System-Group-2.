import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  Bug,
  CheckCircle2,
  Clock,
  FolderGit2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { getExecutiveAnalytics } from '../api/analytics';
import { extractApiError } from '../api/axios';
import { exportAnalyticsCsv, exportAnalyticsPdf } from '../api/exports';
import { getProjects } from '../api/issues';
import AdminSystemStatus from '../components/AdminSystemStatus';
import DataModeBanner from '../components/DataModeBanner';
import ExportReportButtons from '../components/ExportReportButtons';
import {
  CategoryBarChart,
  DefectTrendLineChart,
  SeverityDonutChart,
} from '../components/charts';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { deriveSynchronizedKpis } from '../mocks/analyticsMockData';

export default function AnalyticsDashboard() {
  const { isDemoMode } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [projects, setProjects] = useState([]);
  const [selectedProject, setSelectedProject] = useState('ALL');
  const [analytics, setAnalytics] = useState(null);
  const [isMockData, setIsMockData] = useState(isDemoMode);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    getProjects({ isDemoMode })
      .then((res) => {
        if (active) setProjects(res.data || []);
      })
      .catch(() => {
        if (active) setProjects([]);
      });
    return () => {
      active = false;
    };
  }, [isDemoMode]);

  const loadAnalytics = useCallback(
    async ({ showFeedback = false } = {}) => {
      setLoading(true);
      setError('');
      try {
        const res = await getExecutiveAnalytics({
          isDemoMode,
          projectId: selectedProject,
        });
        setAnalytics(res.data);
        setIsMockData(Boolean(res.isMock));
        if (showFeedback) {
          toast.success('Quality analytics refreshed.');
        }
      } catch (err) {
        const parsed = extractApiError(err, 'Failed to load quality analytics.');
        setError(parsed.message);
        setAnalytics(null);
        if (showFeedback) {
          toast.error(parsed.message);
        }
      } finally {
        setLoading(false);
      }
    },
    [isDemoMode, selectedProject, toast]
  );

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  // Compute KPI card counts directly from the same dataset driving Donut, Trend, and Category charts
  const syncedKpis = useMemo(() => {
    if (!analytics) {
      return {
        totalDefects: 0,
        openDefects: 0,
        resolvedDefects: 0,
        criticalCount: 0,
        resolutionRate30d: 0,
        avgResolutionHours: 0,
      };
    }
    return deriveSynchronizedKpis({
      severityDistribution: analytics.severityDistribution,
      categories: analytics.categories,
      trend30d: analytics.trend30d,
      avgResolutionHours: analytics.kpis?.avgResolutionHours ?? 14.8,
    });
  }, [analytics]);

  const selectedProjectLabel = useMemo(() => {
    if (selectedProject === 'ALL') return 'All Projects';
    const match = projects.find((p) => String(p.id) === String(selectedProject));
    return match ? (match.key ? `${match.key} — ${match.name}` : match.name) : 'Selected Project';
  }, [projects, selectedProject]);

  const kpiCards = [
    {
      key: 'totalDefects',
      label: 'Total Tracked Bugs',
      value: syncedKpis.totalDefects,
      helper: 'Matches Donut & Category totals',
      icon: Bug,
      iconBg: 'bg-slate-100 text-slate-700',
      border: 'border-slate-200',
    },
    {
      key: 'openDefects',
      label: 'Open & Active',
      value: syncedKpis.openDefects,
      helper: 'Matches 30d ending backlog',
      icon: Activity,
      iconBg: 'bg-blue-50 text-blue-600',
      border: 'border-blue-100',
    },
    {
      key: 'criticalCount',
      label: 'Critical Severity',
      value: syncedKpis.criticalCount,
      helper: 'Matches Donut critical slice',
      icon: AlertOctagon,
      iconBg: 'bg-red-50 text-red-600',
      border: 'border-red-100',
    },
    {
      key: 'resolutionRate30d',
      label: '30-Day Resolution Rate',
      value: `${syncedKpis.resolutionRate30d}%`,
      helper: 'Resolved vs. reported (30d)',
      icon: CheckCircle2,
      iconBg: 'bg-emerald-50 text-emerald-600',
      border: 'border-emerald-100',
    },
    {
      key: 'avgResolutionHours',
      label: 'Mean Time to Resolve',
      value: `${syncedKpis.avgResolutionHours}h`,
      helper: 'Average fix turnaround',
      icon: Clock,
      iconBg: 'bg-amber-50 text-amber-600',
      border: 'border-amber-100',
    },
  ];

  const handleSelectSeverity = useCallback(
    (severityKey) => {
      if (!severityKey) return;
      navigate(`/issues?severity=${encodeURIComponent(severityKey)}`);
    },
    [navigate]
  );

  return (
    <div className="space-y-6">
      <DataModeBanner visible={isMockData} className="" />

      {/* Page Header */}
      <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-blue-600" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider text-blue-700">
              Quality Intelligence
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
            Executive Quality Analytics
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Real-time defect severity mix, 30-day resolution velocity, and module concentration.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <label
              htmlFor="analytics-project-filter"
              className="text-xs font-semibold text-slate-600"
            >
              Project
            </label>
            <div className="relative">
              <FolderGit2
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <select
                id="analytics-project-filter"
                value={selectedProject}
                onChange={(e) => setSelectedProject(e.target.value)}
                disabled={loading}
                className="rounded-lg border border-slate-300 bg-white py-2 pl-8 pr-8 text-xs font-semibold text-slate-800 shadow-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-100 disabled:opacity-60"
              >
                <option value="ALL">All Projects</option>
                {projects.map((proj) => (
                  <option key={proj.id} value={String(proj.id)}>
                    {proj.key ? `${proj.key} — ${proj.name}` : proj.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <ExportReportButtons
            disabled={loading || !analytics}
            onExportCsv={() =>
              exportAnalyticsCsv({
                isDemoMode,
                projectId: selectedProject,
                projectLabel: selectedProjectLabel,
                analytics: { ...analytics, kpis: syncedKpis },
              })
            }
            onExportPdf={() =>
              exportAnalyticsPdf({
                isDemoMode,
                projectId: selectedProject,
                projectLabel: selectedProjectLabel,
                analytics: { ...analytics, kpis: syncedKpis },
              })
            }
          />

          <button
            type="button"
            onClick={() => loadAnalytics({ showFeedback: true })}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          <Link
            to="/issues"
            className="inline-flex items-center rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
          >
            Browse Issues
          </Link>
        </div>
      </div>

      {/* Top-Level API Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={loadAnalytics}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Executive KPI Summary Strip */}
      <section aria-label="Key quality indicators">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {kpiCards.map(({ key, label, value, helper, icon: Icon, iconBg, border }) => (
            <div
              key={key}
              className={`rounded-xl border ${border} bg-white p-5 shadow-sm`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">{label}</span>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${iconBg}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
              </div>
              <div className="mt-3">
                {loading ? (
                  <div className="h-8 w-20 animate-pulse rounded bg-slate-200" />
                ) : (
                  <p className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                    {value}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-slate-500">{helper}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Primary Charts Row: Severity Donut + 30-Day Defect Trend Line */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <SeverityDonutChart
          distribution={analytics?.severityDistribution}
          loading={loading}
          error={error}
          onRetry={loadAnalytics}
          onSelectSeverity={handleSelectSeverity}
          height={280}
          className="xl:col-span-5"
        />

        <DefectTrendLineChart
          series={analytics?.trend30d}
          loading={loading}
          error={error}
          onRetry={loadAnalytics}
          height={320}
          className="xl:col-span-7"
        />
      </div>

      {/* Secondary Row: Category / Module Bar Chart */}
      <CategoryBarChart
        categories={analytics?.categories}
        loading={loading}
        error={error}
        onRetry={loadAnalytics}
        height={320}
      />

      {/* Week 6: Admin System Status Panel (GitHub Webhook Sync & API Docs) */}
      <AdminSystemStatus />
    </div>
  );
}

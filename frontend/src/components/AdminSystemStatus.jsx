import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ExternalLink,
  GitBranch,
  RefreshCw,
  Server,
  Shield,
  Webhook,
  XCircle,
} from 'lucide-react';
import { extractApiError } from '../api/axios';
import { getAdminSystemStatus } from '../api/systemStatus';
import { useAuth } from '../context/AuthContext';

const WEBHOOK_BADGES = {
  CONNECTED: {
    label: 'Webhook Connected',
    icon: CheckCircle2,
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  },
  DEGRADED: {
    label: 'Delivery Degraded',
    icon: Activity,
    className: 'border-amber-200 bg-amber-50 text-amber-700',
  },
  DISCONNECTED: {
    label: 'Disconnected',
    icon: XCircle,
    className: 'border-rose-200 bg-rose-50 text-rose-700',
  },
};

function formatTime(isoString) {
  if (!isoString) return '—';
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function AdminSystemStatus({ className = '' }) {
  const { user, isDemoMode } = useAuth();
  const [statusData, setStatusData] = useState(null);
  const [isMock, setIsMock] = useState(Boolean(isDemoMode));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await getAdminSystemStatus({ isDemoMode });
      setStatusData(res.data);
      setIsMock(Boolean(res.isMock));
    } catch (err) {
      const parsed = extractApiError(err, 'Failed to check system status.');
      setError(parsed.message);
    } finally {
      setLoading(false);
    }
  }, [isDemoMode]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  const isAdmin = user?.role === 'ADMIN';
  const webhook = statusData?.githubWebhook || {};
  const webhookBadge = WEBHOOK_BADGES[webhook.status] || WEBHOOK_BADGES.CONNECTED;
  const WebhookIcon = webhookBadge.icon;

  return (
    <section
      aria-label="Admin System Status"
      className={`rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}
    >
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5">
          <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white">
            <Server className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold tracking-tight text-slate-900">
                Admin System Status
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                <Shield className="h-3 w-3 text-slate-500" aria-hidden="true" />
                <span>{isAdmin ? 'Admin Controls' : 'Read-Only Telemetry'}</span>
              </span>
              {!loading && !error && isMock && (
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                  Mock Fallback
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              GitHub webhook synchronization health and live API documentation links.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={loadStatus}
          disabled={loading}
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Check Status</span>
        </button>
      </div>

      {/* Body */}
      <div className="mt-4">
        {loading ? (
          <div
            role="status"
            aria-busy="true"
            className="grid grid-cols-1 gap-4 lg:grid-cols-2"
          >
            <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
            <div className="h-32 animate-pulse rounded-xl bg-slate-100" />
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
              onClick={loadStatus}
              className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 font-semibold text-red-800 hover:bg-red-50"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {/* GitHub Webhook Sync Card */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Webhook className="h-4 w-4 text-slate-700" aria-hidden="true" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                    GitHub Webhook Sync
                  </h3>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${webhookBadge.className}`}
                >
                  <WebhookIcon className="h-3 w-3" aria-hidden="true" />
                  <span>{webhookBadge.label}</span>
                </span>
              </div>

              <dl className="mt-3.5 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Repository</dt>
                  <dd className="inline-flex items-center gap-1 font-mono font-semibold text-slate-800">
                    <GitBranch className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    <span>{webhook.repository}</span>
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Last Webhook Event</dt>
                  <dd className="rounded bg-white px-2 py-0.5 font-mono text-[11px] text-slate-700 border border-slate-200">
                    {webhook.lastEventType}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">Last Synced</dt>
                  <dd className="font-medium text-slate-800">
                    {formatTime(webhook.lastDeliveryAt)}
                  </dd>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-slate-500">24h Delivery Success</dt>
                  <dd className="font-semibold text-emerald-700">
                    {webhook.deliverySuccessRate}% ({webhook.recentDeliveries24h} events)
                  </dd>
                </div>
              </dl>
            </div>

            {/* API Health & Docs Card */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-slate-700" aria-hidden="true" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-700">
                      API Gateway & Documentation
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                      statusData?.apiStatus === 'ONLINE'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200 bg-amber-50 text-amber-800'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        statusData?.apiStatus === 'ONLINE'
                          ? 'bg-emerald-500'
                          : 'bg-amber-500'
                      }`}
                    />
                    <span>
                      {statusData?.apiStatus === 'ONLINE'
                        ? 'Live API Connected'
                        : 'Standalone Mock Mode'}
                    </span>
                  </span>
                </div>

                <dl className="mt-3.5 space-y-2 text-xs">
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <dt className="text-slate-500">API Base URL</dt>
                    <dd className="truncate font-mono text-[11px] font-medium text-slate-800">
                      {statusData?.apiBaseUrl}
                    </dd>
                  </div>
                  <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                    <dt className="text-slate-500">Webhook Endpoint</dt>
                    <dd className="truncate font-mono text-[11px] font-medium text-slate-800">
                      {webhook.endpoint}
                    </dd>
                  </div>
                </dl>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-slate-200/80 pt-3.5">
                <a
                  href={statusData?.apiDocsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-blue-700"
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open API Docs (Swagger)</span>
                  <ExternalLink className="h-3 w-3 opacity-80" aria-hidden="true" />
                </a>

                <a
                  href={statusData?.redocUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50"
                >
                  <span>ReDoc Schema</span>
                  <ExternalLink className="h-3 w-3 text-slate-400" aria-hidden="true" />
                </a>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

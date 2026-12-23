import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  CircleDashed,
  ExternalLink,
  GitCommit,
  Hammer,
  RefreshCw,
  Rocket,
  TestTube2,
  XCircle,
} from 'lucide-react';

const REPO = 'ziyankhan-coder/_Intelligent-Software-Defect-Tracking-System-Group-2.';
const RUNS_URL = `https://api.github.com/repos/${REPO}/actions/runs?per_page=8`;
const ACTIONS_PAGE = `https://github.com/${REPO}/actions`;
const LIVE_URL = 'https://bugflow-app.onrender.com/api/v1/';

const STAGES = [
  {
    icon: GitCommit,
    title: 'Commit',
    text: 'Push to main or a feature branch, or open a pull request into main.',
  },
  {
    icon: TestTube2,
    title: 'Test',
    text: 'Django system check, then the pytest suite (API, RBAC, collaboration, exports, readiness).',
  },
  {
    icon: Hammer,
    title: 'Build',
    text: 'Production Docker images for the Django backend and the React frontend.',
  },
  {
    icon: Rocket,
    title: 'Deploy',
    text: 'Render builds from main using build.sh: frontend build, migrations, static files.',
  },
];

function runState(run) {
  if (run.status !== 'completed') return { label: 'Running', tone: 'amber', icon: CircleDashed };
  if (run.conclusion === 'success') return { label: 'Passed', tone: 'emerald', icon: CheckCircle2 };
  return { label: 'Failed', tone: 'rose', icon: XCircle };
}

const TONES = {
  emerald: 'border-emerald-200 bg-emerald-50 text-emerald-700',
  amber: 'border-amber-200 bg-amber-50 text-amber-700',
  rose: 'border-rose-200 bg-rose-50 text-rose-700',
};

function formatTime(iso) {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export default function CicdPage() {
  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [live, setLive] = useState('checking');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(RUNS_URL, { headers: { Accept: 'application/vnd.github+json' } });
      if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
      const data = await res.json();
      setRuns(data.workflow_runs || []);
    } catch (err) {
      setError(err.message || 'Could not load pipeline runs.');
    } finally {
      setLoading(false);
    }
    try {
      const res = await fetch(LIVE_URL);
      setLive(res.ok ? 'up' : 'down');
    } catch {
      setLive('down');
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const latest = runs[0];
  const latestState = latest ? runState(latest) : null;

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">CI/CD Pipeline</h1>
          <p className="mt-1 text-sm text-slate-600">
            Every change is tested and built automatically before it reaches the live app.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <a
            href={ACTIONS_PAGE}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700"
          >
            Open GitHub Actions
            <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>

      <section aria-label="Pipeline stages" className="grid grid-cols-1 gap-4 md:grid-cols-4">
        {STAGES.map(({ icon: Icon, title, text }, idx) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-600">
                <Icon className="h-5 w-5" />
              </span>
              <p className="text-sm font-semibold text-slate-900">
                {idx + 1}. {title}
              </p>
            </div>
            <p className="mt-3 text-sm text-slate-600">{text}</p>
          </div>
        ))}
      </section>

      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Latest pipeline run</p>
          {latest ? (
            <div className="mt-3 flex items-center gap-3">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${TONES[latestState.tone]}`}
              >
                <latestState.icon className="h-4 w-4" />
                {latestState.label}
              </span>
              <span className="text-sm text-slate-600">
                {latest.head_branch} · {formatTime(latest.created_at)}
              </span>
            </div>
          ) : (
            <p className="mt-3 text-sm text-slate-600">{loading ? 'Loading…' : 'No runs to show.'}</p>
          )}
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">Live deployment</p>
          <div className="mt-3 flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold ${
                live === 'up' ? TONES.emerald : live === 'down' ? TONES.rose : TONES.amber
              }`}
            >
              {live === 'up' ? 'API running' : live === 'down' ? 'API not reachable' : 'Checking…'}
            </span>
            <a href={LIVE_URL} target="_blank" rel="noreferrer" className="text-sm text-blue-600 hover:underline">
              bugflow-app.onrender.com
            </a>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Recent runs</h2>
        </div>
        {error && (
          <p className="px-5 py-4 text-sm text-amber-700">
            Live run history is unavailable right now ({error}). Use the GitHub Actions button above.
          </p>
        )}
        <ul className="divide-y divide-slate-100">
          {runs.map((run) => {
            const state = runState(run);
            return (
              <li key={run.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-900">
                    {run.display_title || run.name}
                  </p>
                  <p className="text-xs text-slate-500">
                    {run.head_branch} · {run.head_sha.slice(0, 7)} · {formatTime(run.created_at)}
                  </p>
                </div>
                <a
                  href={run.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${TONES[state.tone]}`}
                >
                  <state.icon className="h-3.5 w-3.5" />
                  {state.label}
                </a>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

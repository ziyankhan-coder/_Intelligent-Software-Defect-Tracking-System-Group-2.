import { memo, useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import ChartCard from './ChartCard';
import PlotlyChart from './PlotlyChart';

/**
 * 30-Day Defect Trend Line Chart built on PlotlyChart.
 * Visualizes daily reported defects, resolved defects, and optionally active backlog.
 *
 * @param {Object} props
 * @param {Array<{ date: string, label?: string, reported: number, resolved: number, netOpen?: number }>} [props.series=[]]
 * @param {boolean} [props.loading=false] - Loading state flag.
 * @param {string} [props.error=''] - Error message.
 * @param {Function} [props.onRetry] - Retry callback when error occurs.
 * @param {number} [props.height=300] - Chart height in pixels.
 * @param {string} [props.className=''] - Optional extra card classes.
 */
function DefectTrendLineChart({
  series = [],
  loading = false,
  error = '',
  onRetry,
  height = 300,
  className = '',
}) {
  const [showBacklog, setShowBacklog] = useState(true);

  const safeSeries = useMemo(
    () => (Array.isArray(series) ? series : []),
    [series]
  );

  const totals = useMemo(() => {
    return safeSeries.reduce(
      (acc, pt) => ({
        reported: acc.reported + Number(pt?.reported || 0),
        resolved: acc.resolved + Number(pt?.resolved || 0),
      }),
      { reported: 0, resolved: 0 }
    );
  }, [safeSeries]);

  const plotData = useMemo(() => {
    if (safeSeries.length === 0) return [];

    const xValues = safeSeries.map((pt) => pt.label || pt.date);
    const traces = [
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Reported',
        x: xValues,
        y: safeSeries.map((pt) => Number(pt.reported || 0)),
        line: {
          color: '#2563eb', // blue-600
          width: 2.5,
          shape: 'spline',
          smoothing: 0.4,
        },
        marker: {
          size: 5,
          color: '#2563eb',
        },
        fill: 'tozeroy',
        fillcolor: 'rgba(37, 99, 235, 0.08)',
        hovertemplate: '<b>%{x}</b><br>Reported: %{y}<extra></extra>',
      },
      {
        type: 'scatter',
        mode: 'lines+markers',
        name: 'Resolved',
        x: xValues,
        y: safeSeries.map((pt) => Number(pt.resolved || 0)),
        line: {
          color: '#10b981', // emerald-500
          width: 2.5,
          shape: 'spline',
          smoothing: 0.4,
        },
        marker: {
          size: 5,
          color: '#10b981',
        },
        hovertemplate: '<b>%{x}</b><br>Resolved: %{y}<extra></extra>',
      },
    ];

    const hasNetOpen = safeSeries.some(
      (pt) => pt.netOpen !== undefined && pt.netOpen !== null
    );
    if (showBacklog && hasNetOpen) {
      traces.push({
        type: 'scatter',
        mode: 'lines',
        name: 'Active Backlog',
        x: xValues,
        y: safeSeries.map((pt) => Number(pt.netOpen || 0)),
        yaxis: 'y2',
        line: {
          color: '#f59e0b', // amber-500
          width: 2,
          dash: 'dot',
        },
        hovertemplate: '<b>%{x}</b><br>Active Backlog: %{y}<extra></extra>',
      });
    }

    return traces;
  }, [safeSeries, showBacklog]);

  const layout = useMemo(
    () => ({
      margin: {
        l: 52,
        r: showBacklog ? 68 : 24,
        t: 44,
        b: 52,
      },
      hovermode: 'x unified',
      legend: {
        orientation: 'h',
        x: 0,
        xanchor: 'left',
        y: 1.15,
        yanchor: 'bottom',
        font: { size: 11, color: '#475569' },
      },
      xaxis: {
        type: 'category',
        tickangle: -30,
        nticks: 8,
        automargin: true,
        showgrid: false,
        linecolor: '#e2e8f0',
        tickfont: { size: 11, color: '#64748b' },
      },
      yaxis: {
        title: {
          text: 'Daily Defects',
          standoff: 10,
          font: { size: 11, color: '#64748b' },
        },
        automargin: true,
        rangemode: 'tozero',
        gridcolor: '#f1f5f9',
        zerolinecolor: '#e2e8f0',
        tickfont: { size: 11, color: '#64748b' },
      },
      ...(showBacklog
        ? {
            yaxis2: {
              title: {
                text: 'Backlog',
                standoff: 12,
                font: { size: 11, color: '#d97706' },
              },
              automargin: true,
              overlaying: 'y',
              side: 'right',
              rangemode: 'tozero',
              showgrid: false,
              tickfont: { size: 11, color: '#d97706' },
              ticks: 'outside',
              ticklen: 4,
              tickcolor: 'rgba(217, 119, 6, 0.35)',
            },
          }
        : {}),
    }),
    [showBacklog]
  );

  const headerRight = (
    <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end">
      <div className="inline-flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-600">
        <span>
          30d Reported:{' '}
          <strong className="text-blue-700">{totals.reported}</strong>
        </span>
        <span className="text-slate-300">|</span>
        <span>
          30d Resolved:{' '}
          <strong className="text-emerald-700">{totals.resolved}</strong>
        </span>
      </div>
      <button
        type="button"
        onClick={() => setShowBacklog((prev) => !prev)}
        aria-pressed={showBacklog}
        className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
          showBacklog
            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
        }`}
      >
        {showBacklog ? 'Hide Backlog' : 'Show Backlog'}
      </button>
    </div>
  );

  return (
    <ChartCard
      title="30-Day Defect Trend"
      subtitle="Daily reported vs. resolved defect velocity over the past 30 days"
      icon={TrendingUp}
      headerRight={headerRight}
      className={className}
    >
      <PlotlyChart
        data={plotData}
        layout={layout}
        height={height}
        loading={loading}
        error={error}
        onRetry={onRetry}
        isEmpty={!loading && !error && safeSeries.length === 0}
        emptyTitle="No 30-day trend history"
        emptyMessage="Defect trend metrics will appear once activity is logged in the past 30 days."
        ariaLabel="30-Day Defect Trend Line Chart comparing reported and resolved bugs"
      />
    </ChartCard>
  );
}

export default memo(DefectTrendLineChart);

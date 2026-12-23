import { memo, useCallback, useMemo } from 'react';
import { PieChart } from 'lucide-react';
import ChartCard from './ChartCard';
import PlotlyChart from './PlotlyChart';

const SEVERITY_CHART_COLORS = {
  CRITICAL: '#ef4444',
  HIGH: '#f97316',
  MEDIUM: '#eab308',
  LOW: '#64748b',
  TRIVIAL: '#cbd5e1',
};

const SEVERITY_ORDER = [
  { key: 'CRITICAL', lower: 'critical', label: 'Critical', dotClass: 'bg-red-500' },
  { key: 'HIGH', lower: 'high', label: 'High', dotClass: 'bg-orange-500' },
  { key: 'MEDIUM', lower: 'medium', label: 'Medium', dotClass: 'bg-yellow-500' },
  { key: 'LOW', lower: 'low', label: 'Low', dotClass: 'bg-slate-500' },
  { key: 'TRIVIAL', lower: 'trivial', label: 'Trivial', dotClass: 'bg-slate-300' },
];

/**
 * Normalizes either a summary dictionary ({ critical, high, ... }) or an array
 * ([{ key/severity, label, count }]) into an ordered list of severity slices.
 */
function normalizeSeverityItems(distribution) {
  if (!distribution) return [];

  if (Array.isArray(distribution)) {
    const map = new Map();
    distribution.forEach((item) => {
      const k = String(item?.key || item?.severity || item?.label || '').toUpperCase();
      if (k) map.set(k, Number(item?.count ?? item?.value ?? 0));
    });
    return SEVERITY_ORDER.map((meta) => ({
      ...meta,
      count: map.get(meta.key) ?? 0,
    }));
  }

  return SEVERITY_ORDER.map((meta) => ({
    ...meta,
    count: Number(distribution[meta.lower] ?? distribution[meta.key] ?? 0),
  }));
}

/**
 * Bug Severity Donut Chart built on PlotlyChart.
 *
 * @param {Object} props
 * @param {Object|Array} [props.distribution] - Severity counts keyed by severity or array of items.
 * @param {boolean} [props.loading=false] - Loading skeleton flag.
 * @param {string} [props.error=''] - Error banner message.
 * @param {Function} [props.onRetry] - Retry callback on error.
 * @param {Function} [props.onSelectSeverity] - Optional callback invoked with severity key on slice click.
 * @param {number} [props.height=280] - Plotly container height in px.
 * @param {string} [props.className=''] - Optional extra classes for ChartCard.
 */
function SeverityDonutChart({
  distribution,
  loading = false,
  error = '',
  onRetry,
  onSelectSeverity,
  height = 280,
  className = '',
}) {
  const items = useMemo(() => normalizeSeverityItems(distribution), [distribution]);
  const total = useMemo(
    () => items.reduce((sum, item) => sum + item.count, 0),
    [items]
  );

  const nonZeroItems = useMemo(
    () => items.filter((item) => item.count > 0),
    [items]
  );

  const plotData = useMemo(() => {
    if (total === 0) return [];
    return [
      {
        type: 'pie',
        values: nonZeroItems.map((item) => item.count),
        labels: nonZeroItems.map((item) => item.label),
        customdata: nonZeroItems.map((item) => item.key),
        hole: 0.62,
        sort: false,
        direction: 'clockwise',
        textinfo: 'percent',
        textposition: 'inside',
        insidetextorientation: 'horizontal',
        textfont: {
          size: 11,
          color: '#ffffff',
          family: 'Inter, system-ui, sans-serif',
        },
        marker: {
          colors: nonZeroItems.map((item) => SEVERITY_CHART_COLORS[item.key]),
          line: {
            color: '#ffffff',
            width: 2,
          },
        },
        hovertemplate:
          '<b>%{label}</b><br>Defects: %{value}<br>Share: %{percent}<extra></extra>',
      },
    ];
  }, [nonZeroItems, total]);

  const layout = useMemo(
    () => ({
      showlegend: false,
      margin: { l: 12, r: 12, t: 12, b: 12 },
      annotations: [
        {
          text: `<b style="font-size:22px;color:#0f172a">${total}</b><br><span style="font-size:11px;color:#64748b">Total Bugs</span>`,
          x: 0.5,
          y: 0.5,
          xref: 'paper',
          yref: 'paper',
          showarrow: false,
          align: 'center',
        },
      ],
    }),
    [total]
  );

  const handlePointClick = useCallback(
    (event) => {
      if (!onSelectSeverity) return;
      const point = event?.points?.[0];
      const severityKey = point?.customdata;
      if (severityKey) {
        onSelectSeverity(severityKey);
      }
    },
    [onSelectSeverity]
  );

  const footer = (
    <ul
      className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs sm:grid-cols-3 lg:grid-cols-2"
      aria-label="Severity breakdown legend"
    >
      {items.map((item) => {
        const pct = total > 0 ? Math.round((item.count / total) * 100) : 0;
        return (
          <li key={item.key} className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2 min-w-0 text-slate-600">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${item.dotClass}`}
                aria-hidden="true"
              />
              <span className="truncate font-medium">{item.label}</span>
            </span>
            <span className="shrink-0 font-semibold text-slate-900">
              {item.count}{' '}
              <span className="font-normal text-slate-400">({pct}%)</span>
            </span>
          </li>
        );
      })}
    </ul>
  );

  return (
    <ChartCard
      title="Bug Severity Distribution"
      subtitle="Active and historical defects grouped by severity level"
      icon={PieChart}
      footer={!loading && !error && total > 0 ? footer : null}
      className={className}
    >
      <PlotlyChart
        data={plotData}
        layout={layout}
        height={height}
        loading={loading}
        error={error}
        onRetry={onRetry}
        isEmpty={!loading && !error && total === 0}
        emptyTitle="No severity data recorded"
        emptyMessage="No defects matched the selected project scope."
        ariaLabel={`Bug Severity Donut Chart showing ${total} total bugs`}
        onPointClick={onSelectSeverity ? handlePointClick : undefined}
      />
    </ChartCard>
  );
}

export default memo(SeverityDonutChart);

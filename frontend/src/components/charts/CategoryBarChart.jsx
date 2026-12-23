import { memo, useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import ChartCard from './ChartCard';
import PlotlyChart from './PlotlyChart';

/**
 * Category / Module Bar Chart built on PlotlyChart.
 * Supports toggling between Open vs. Resolved stacked view and Grouped comparison.
 *
 * @param {Object} props
 * @param {Array<{ category: string, open: number, resolved: number, total?: number }>} [props.categories=[]]
 * @param {boolean} [props.loading=false] - Loading skeleton state.
 * @param {string} [props.error=''] - Error message.
 * @param {Function} [props.onRetry] - Retry callback.
 * @param {number} [props.height=320] - Container height in px.
 * @param {string} [props.className=''] - Optional extra card classes.
 */
function CategoryBarChart({
  categories = [],
  loading = false,
  error = '',
  onRetry,
  height = 320,
  className = '',
}) {
  const [barMode, setBarMode] = useState('stack'); // 'stack' | 'group'

  const safeCategories = useMemo(
    () =>
      (Array.isArray(categories) ? categories : [])
        .map((item) => ({
          category: item.category || item.module || 'Uncategorized',
          open: Number(item.open ?? 0),
          resolved: Number(item.resolved ?? 0),
          total: Number(item.total ?? Number(item.open ?? 0) + Number(item.resolved ?? 0)),
        }))
        .sort((a, b) => b.total - a.total),
    [categories]
  );

  const plotData = useMemo(() => {
    if (safeCategories.length === 0) return [];
    const labels = safeCategories.map((c) => c.category);

    return [
      {
        type: 'bar',
        name: 'Open / Active',
        x: labels,
        y: safeCategories.map((c) => c.open),
        marker: {
          color: '#2563eb', // blue-600
        },
        hovertemplate: '<b>%{x}</b><br>Open / Active: %{y}<extra></extra>',
      },
      {
        type: 'bar',
        name: 'Resolved / Closed',
        x: labels,
        y: safeCategories.map((c) => c.resolved),
        marker: {
          color: '#10b981', // emerald-500
        },
        hovertemplate: '<b>%{x}</b><br>Resolved / Closed: %{y}<extra></extra>',
      },
    ];
  }, [safeCategories]);

  const layout = useMemo(
    () => ({
      barmode: barMode,
      bargap: 0.32,
      margin: {
        l: 44,
        r: 18,
        t: 36,
        b: 56,
      },
      legend: {
        orientation: 'h',
        x: 0,
        y: 1.14,
        font: { size: 11, color: '#475569' },
      },
      xaxis: {
        type: 'category',
        tickangle: safeCategories.length > 6 ? -20 : 0,
        automargin: true,
        showgrid: false,
        linecolor: '#e2e8f0',
        tickfont: { size: 11, color: '#475569' },
      },
      yaxis: {
        title: {
          text: 'Defects',
          font: { size: 11, color: '#64748b' },
        },
        rangemode: 'tozero',
        dtick: 1,
        gridcolor: '#f1f5f9',
        zerolinecolor: '#e2e8f0',
        tickfont: { size: 11, color: '#64748b' },
      },
    }),
    [barMode, safeCategories.length]
  );

  const headerRight = (
    <div
      role="group"
      aria-label="Bar chart layout mode"
      className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs"
    >
      <button
        type="button"
        onClick={() => setBarMode('stack')}
        aria-pressed={barMode === 'stack'}
        className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
          barMode === 'stack'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        Stacked
      </button>
      <button
        type="button"
        onClick={() => setBarMode('group')}
        aria-pressed={barMode === 'group'}
        className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
          barMode === 'group'
            ? 'bg-white text-slate-900 shadow-sm'
            : 'text-slate-600 hover:text-slate-900'
        }`}
      >
        Grouped
      </button>
    </div>
  );

  return (
    <ChartCard
      title="Defects by Category & Module"
      subtitle="Open vs. resolved defect volume across application modules"
      icon={BarChart3}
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
        isEmpty={!loading && !error && safeCategories.length === 0}
        emptyTitle="No category breakdown available"
        emptyMessage="Categorized bugs by module will appear here once issues are logged."
        ariaLabel="Category Bar Chart comparing open and resolved defects by module"
      />
    </ChartCard>
  );
}

export default memo(CategoryBarChart);

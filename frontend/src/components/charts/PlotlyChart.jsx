import { Suspense, lazy, memo, useMemo } from 'react';
import { AlertCircle, BarChart2, RefreshCw } from 'lucide-react';
import { ChartSkeleton } from '../LoadingSkeleton';

const LazyPlotlyPlot = lazy(() => import('./PlotlyPlotInner'));

const BASE_CONFIG = {
  responsive: true,
  displayModeBar: 'hover',
  displaylogo: false,
  modeBarButtonsToRemove: [
    'lasso2d',
    'select2d',
    'autoScale2d',
    'toggleSpikelines',
    'hoverClosestCartesian',
    'hoverCompareCartesian',
  ],
};

const BASE_LAYOUT = {
  autosize: true,
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: {
    family: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif',
    color: '#334155',
    size: 12,
  },
  hoverlabel: {
    bgcolor: '#0f172a',
    bordercolor: '#1e293b',
    font: {
      family: 'Inter, system-ui, sans-serif',
      color: '#f8fafc',
      size: 12,
    },
  },
  margin: {
    l: 44,
    r: 18,
    t: 20,
    b: 44,
  },
};

/**
 * Responsive, accessible, lazy-loaded wrapper around react-plotly.js with unified
 * loading, empty, and error states.
 */
function PlotlyChart({
  data = [],
  layout = {},
  config = {},
  height = 320,
  loading = false,
  error = '',
  onRetry,
  isEmpty = false,
  emptyTitle = 'No chart data available',
  emptyMessage = 'Adjust your filters or report defects to populate this chart.',
  ariaLabel,
  onPointClick,
  className = '',
}) {
  const mergedLayout = useMemo(
    () => ({
      ...BASE_LAYOUT,
      ...layout,
      font: {
        ...BASE_LAYOUT.font,
        ...(layout.font || {}),
      },
      hoverlabel: {
        ...BASE_LAYOUT.hoverlabel,
        ...(layout.hoverlabel || {}),
      },
      margin: {
        ...BASE_LAYOUT.margin,
        ...(layout.margin || {}),
      },
      autosize: true,
    }),
    [layout]
  );

  const mergedConfig = useMemo(
    () => ({
      ...BASE_CONFIG,
      ...config,
    }),
    [config]
  );

  if (loading) {
    return (
      <ChartSkeleton
        height={height}
        label={`Loading ${ariaLabel || 'chart'}`}
        className={className}
      />
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        style={{ minHeight: height }}
        className={`flex flex-col items-center justify-center rounded-lg border border-red-200 bg-red-50/70 px-5 py-8 text-center ${className}`}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-600">
          <AlertCircle className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="mt-3 text-sm font-semibold text-red-900">Unable to load chart</p>
        <p className="mt-1 max-w-sm text-xs text-red-700">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 shadow-sm transition-colors hover:bg-red-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retry</span>
          </button>
        )}
      </div>
    );
  }

  if (isEmpty || !Array.isArray(data) || data.length === 0) {
    return (
      <div
        role="status"
        style={{ minHeight: height }}
        className={`flex flex-col items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-5 py-8 text-center ${className}`}
      >
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-slate-100 text-slate-400">
          <BarChart2 className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="mt-3 text-sm font-semibold text-slate-800">{emptyTitle}</p>
        <p className="mt-1 max-w-sm text-xs text-slate-500">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <Suspense
      fallback={
        <ChartSkeleton
          height={height}
          label={`Initializing ${ariaLabel || 'chart'}`}
          className={className}
        />
      }
    >
      <LazyPlotlyPlot
        data={data}
        layout={mergedLayout}
        config={mergedConfig}
        height={height}
        ariaLabel={ariaLabel}
        onPointClick={onPointClick}
        className={className}
      />
    </Suspense>
  );
}

export default memo(PlotlyChart);

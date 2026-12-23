import createPlotlyComponent from 'react-plotly.js/factory';
import PlotlyModule from 'plotly.js/dist/plotly-basic.min.js';

// Resolve UMD/CJS default export cleanly under Vite ESM bundling
export const Plotly = PlotlyModule?.default || PlotlyModule;

// Reusable react-plotly.js Plot component configured with the lean plotly-basic bundle
export const Plot = createPlotlyComponent(Plotly);

export const SEVERITY_CHART_COLORS = {
  CRITICAL: '#ef4444', // red-500
  HIGH: '#f97316',     // orange-500
  MEDIUM: '#eab308',   // yellow-500
  LOW: '#64748b',      // slate-500
  TRIVIAL: '#cbd5e1',  // slate-300
};

export const PLOTLY_BASE_CONFIG = {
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

export const PLOTLY_BASE_LAYOUT = {
  autosize: true,
  paper_bgcolor: 'rgba(0,0,0,0)',
  plot_bgcolor: 'rgba(0,0,0,0)',
  font: {
    family: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif',
    color: '#334155', // slate-700
    size: 12,
  },
  hoverlabel: {
    bgcolor: '#0f172a', // slate-900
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

import { memo, useEffect, useRef } from 'react';
import { Plot, Plotly } from './plotlyConfig';

/**
 * Inner Plotly renderer loaded lazily via React.lazy so the 1MB+ Plotly bundle
 * stays out of the initial application chunk.
 */
function PlotlyPlotInner({
  data,
  layout,
  config,
  height,
  ariaLabel,
  onPointClick,
  className = '',
}) {
  const containerRef = useRef(null);
  const graphDivRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;

    let rafId = null;
    const observer = new ResizeObserver(() => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (graphDivRef.current && Plotly?.Plots?.resize) {
          try {
            Plotly.Plots.resize(graphDivRef.current);
          } catch {
            // Ignore resize calls while chart is unmounting
          }
        }
      });
    });

    observer.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      role="region"
      aria-label={ariaLabel}
      style={{ height }}
      className={`relative w-full min-w-0 ${className}`}
    >
      <Plot
        data={data}
        layout={layout}
        config={config}
        useResizeHandler
        style={{ width: '100%', height: '100%' }}
        className="h-full w-full"
        onInitialized={(_, gd) => {
          graphDivRef.current = gd;
        }}
        onUpdate={(_, gd) => {
          graphDivRef.current = gd;
        }}
        onClick={onPointClick}
      />
    </div>
  );
}

export default memo(PlotlyPlotInner);

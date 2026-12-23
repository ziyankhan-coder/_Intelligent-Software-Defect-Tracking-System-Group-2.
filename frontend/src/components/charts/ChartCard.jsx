import { memo, useId } from 'react';

/**
 * Reusable responsive card container for BugFlow analytics charts.
 *
 * @param {Object} props
 * @param {string} props.title - Card heading displayed to the user.
 * @param {string} [props.subtitle] - Optional secondary description below the title.
 * @param {React.ComponentType<{ className?: string }>} [props.icon] - Optional Lucide icon component.
 * @param {React.ReactNode} [props.headerRight] - Optional controls/badges aligned on the top right.
 * @param {React.ReactNode} [props.footer] - Optional summary or legend content rendered below the chart.
 * @param {string} [props.className] - Extra Tailwind classes for grid spanning or spacing.
 * @param {React.ReactNode} props.children - Chart body content.
 */
function ChartCard({
  title,
  subtitle,
  icon: Icon,
  headerRight,
  footer,
  className = '',
  children,
}) {
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className={`flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 ${className}`}
    >
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-2.5 min-w-0">
          {Icon && (
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Icon className="h-4 w-4" aria-hidden="true" />
            </div>
          )}
          <div className="min-w-0">
            <h2
              id={headingId}
              className="text-base font-semibold tracking-tight text-slate-900"
            >
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
            )}
          </div>
        </div>
        {headerRight && <div className="shrink-0">{headerRight}</div>}
      </div>

      <div className="flex-1 min-w-0">{children}</div>

      {footer && (
        <div className="mt-4 border-t border-slate-100 pt-3.5">{footer}</div>
      )}
    </section>
  );
}

export default memo(ChartCard);

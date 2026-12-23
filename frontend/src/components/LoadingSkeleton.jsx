import { memo } from 'react';

export const ChartSkeleton = memo(function ChartSkeleton({
  height = 320,
  label = 'Loading chart...',
  className = '',
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      style={{ height }}
      className={`flex flex-col justify-between rounded-lg border border-slate-100 bg-slate-50/70 p-4 ${className}`}
    >
      <div className="flex items-center justify-between">
        <div className="h-3.5 w-28 animate-pulse rounded bg-slate-200" />
        <div className="h-3.5 w-16 animate-pulse rounded bg-slate-200" />
      </div>
      <div className="my-auto flex items-end justify-around gap-3 px-4 py-6">
        <div className="h-24 w-8 animate-pulse rounded-t bg-slate-200" />
        <div className="h-36 w-8 animate-pulse rounded-t bg-slate-200" />
        <div className="h-20 w-8 animate-pulse rounded-t bg-slate-200" />
        <div className="h-40 w-8 animate-pulse rounded-t bg-slate-200" />
        <div className="h-28 w-8 animate-pulse rounded-t bg-slate-200" />
      </div>
      <div className="flex justify-center gap-4">
        <div className="h-3 w-16 animate-pulse rounded bg-slate-200" />
        <div className="h-3 w-16 animate-pulse rounded bg-slate-200" />
      </div>
    </div>
  );
});

export const SprintSectionSkeleton = memo(function SprintSectionSkeleton({ count = 2 }) {
  return (
    <div className="space-y-5" role="status" aria-busy="true" aria-label="Loading sprints">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm space-y-4"
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-2">
              <div className="h-5 w-48 animate-pulse rounded bg-slate-200" />
              <div className="h-3.5 w-72 animate-pulse rounded bg-slate-100" />
            </div>
            <div className="h-8 w-28 animate-pulse rounded-lg bg-slate-200" />
          </div>
          <div className="space-y-2.5">
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
});

export const TableRowsSkeleton = memo(function TableRowsSkeleton({ rows = 5, colSpan = 9 }) {
  return (
    <>
      {Array.from({ length: rows }).map((_, idx) => (
        <tr key={idx} aria-hidden="true">
          <td colSpan={colSpan} className="px-5 py-4">
            <div className="h-6 animate-pulse rounded bg-slate-100" />
          </td>
        </tr>
      ))}
    </>
  );
});

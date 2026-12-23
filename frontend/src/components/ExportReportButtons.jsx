import { memo, useCallback, useState } from 'react';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { useToast } from '../context/ToastContext';

/**
 * Reusable Export PDF and Export CSV action buttons with independent loading spinners
 * and global toast notifications.
 */
function ExportReportButtons({
  onExportCsv,
  onExportPdf,
  disabled = false,
  onSuccess,
  onError,
  className = '',
}) {
  const toast = useToast();
  const [exportingCsv, setExportingCsv] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const handleExport = useCallback(
    async (type, handler, setBusy) => {
      if (!handler || disabled || exportingCsv || exportingPdf) return;
      setBusy(true);
      try {
        const result = await handler();
        const message = result?.filename
          ? `Downloaded ${result.filename}`
          : `${type} export completed.`;
        toast.success(message);
        if (onSuccess) onSuccess(message);
      } catch (err) {
        const message = err?.message || `Unable to export ${type} file.`;
        toast.error(message);
        if (onError) onError(message);
      } finally {
        setBusy(false);
      }
    },
    [disabled, exportingCsv, exportingPdf, onError, onSuccess, toast]
  );

  return (
    <div className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
      <button
        type="button"
        onClick={() => handleExport('CSV', onExportCsv, setExportingCsv)}
        disabled={disabled || exportingCsv || exportingPdf}
        aria-busy={exportingCsv}
        aria-label="Export CSV report"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {exportingCsv ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
        ) : (
          <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
        )}
        <span>{exportingCsv ? 'Exporting CSV...' : 'Export CSV'}</span>
      </button>

      <button
        type="button"
        onClick={() => handleExport('PDF', onExportPdf, setExportingPdf)}
        disabled={disabled || exportingCsv || exportingPdf}
        aria-busy={exportingPdf}
        aria-label="Export PDF report"
        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-sm transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {exportingPdf ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600" aria-hidden="true" />
        ) : (
          <FileText className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
        )}
        <span>{exportingPdf ? 'Exporting PDF...' : 'Export PDF'}</span>
      </button>
    </div>
  );
}

export default memo(ExportReportButtons);

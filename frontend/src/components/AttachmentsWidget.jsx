import { useRef, useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  Image as ImageIcon,
  Maximize2,
  Paperclip,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { getPersonDisplayName } from './UserAvatar';

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isImageFile(file) {
  return file.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|svg)$/i.test(file.name);
}

function isLogFile(file) {
  return (
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    /\.(log|txt|json|trace|out|err)$/i.test(file.name)
  );
}

/**
 * Screenshot & Error Log Upload Widget with Image Preview (Milestone 2 - Feature 3)
 */
export default function AttachmentsWidget({
  attachments = [],
  onAddAttachment,
  onDeleteAttachment,
}) {
  const fileInputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [uploadError, setUploadError] = useState('');
  const [previewImage, setPreviewImage] = useState(null);
  const [expandedLogId, setExpandedLogId] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const processFiles = (fileList) => {
    setUploadError('');
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    files.forEach((file) => {
      if (file.size > 4 * 1024 * 1024) {
        setUploadError(`"${file.name}" exceeds the 4 MB browser preview limit.`);
        return;
      }

      if (isImageFile(file)) {
        const reader = new FileReader();
        reader.onload = () => {
          onAddAttachment({
            kind: 'image',
            name: file.name,
            size: file.size,
            mimeType: file.type || 'image/png',
            dataUrl: reader.result,
          });
        };
        reader.readAsDataURL(file);
      } else if (isLogFile(file)) {
        const reader = new FileReader();
        reader.onload = () => {
          onAddAttachment({
            kind: 'log',
            name: file.name,
            size: file.size,
            mimeType: file.type || 'text/plain',
            content: String(reader.result || '').slice(0, 20000),
          });
        };
        reader.readAsText(file);
      } else {
        setUploadError(
          `Unsupported file "${file.name}". Please upload screenshots (.png, .jpg, .webp, .gif) or logs (.log, .txt, .json).`
        );
      }
    });
  };

  const handleCopyLog = async (att) => {
    try {
      await navigator.clipboard.writeText(att.content || '');
      setCopiedId(att.id);
      setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API may be restricted
    }
  };

  const imageAttachments = attachments.filter((a) => a.kind === 'image');
  const logAttachments = attachments.filter((a) => a.kind !== 'image');

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2">
          <Paperclip className="h-5 w-5 text-blue-600" />
          <h2 className="text-base font-bold text-slate-900">
            Screenshots &amp; Error Logs ({attachments.length})
          </h2>
        </div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-medium text-amber-800">
          Mock Store (API Pending)
        </span>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          processFiles(e.dataTransfer.files);
        }}
        className={`mt-4 flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition-colors ${
          dragOver
            ? 'border-blue-500 bg-blue-50/60'
            : 'border-slate-300 bg-slate-50/70 hover:border-blue-400'
        }`}
      >
        <Upload className="h-7 w-7 text-slate-400" />
        <p className="mt-2 text-sm font-medium text-slate-700">
          Drag and drop screenshots or error logs here
        </p>
        <p className="mt-0.5 text-xs text-slate-500">
          Supports PNG, JPG, GIF, WebP screenshots and .log, .txt, .json stack traces (max 4 MB)
        </p>
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Browse Files</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept="image/*,.log,.txt,.json,.trace,.out,.err"
            onChange={(e) => {
              processFiles(e.target.files);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </div>

      {uploadError && (
        <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
          {uploadError}
        </div>
      )}

      {/* Screenshot Previews */}
      {imageAttachments.length > 0 && (
        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Screenshots ({imageAttachments.length})
          </h3>
          <div className="mt-2.5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {imageAttachments.map((att) => (
              <div
                key={att.id}
                className="group overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
              >
                <div className="relative h-40 w-full overflow-hidden bg-slate-900/5">
                  <img
                    src={att.dataUrl}
                    alt={att.name}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                  <button
                    type="button"
                    onClick={() => setPreviewImage(att)}
                    className="absolute right-2 top-2 inline-flex items-center gap-1 rounded-lg bg-slate-900/75 px-2 py-1 text-[11px] font-medium text-white opacity-90 hover:bg-slate-900"
                  >
                    <Maximize2 className="h-3 w-3" />
                    <span>Preview</span>
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800">{att.name}</p>
                    <p className="text-[11px] text-slate-500">
                      {formatBytes(att.size)} • {getPersonDisplayName(att.uploadedBy)}
                    </p>
                  </div>
                  {onDeleteAttachment && (
                    <button
                      type="button"
                      onClick={() => onDeleteAttachment(att.id)}
                      aria-label={`Remove ${att.name}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error Logs */}
      {logAttachments.length > 0 && (
        <div className="mt-5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Error Logs &amp; Traces ({logAttachments.length})
          </h3>
          <div className="mt-2.5 space-y-2.5">
            {logAttachments.map((att) => {
              const isExpanded = expandedLogId === att.id;
              return (
                <div
                  key={att.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700">
                        <FileText className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-slate-800">
                          {att.name}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          {formatBytes(att.size)} • Uploaded by {getPersonDisplayName(att.uploadedBy)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyLog(att)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {copiedId === att.id ? (
                          <>
                            <Check className="h-3 w-3 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedLogId(isExpanded ? null : att.id)}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                      >
                        {isExpanded ? 'Hide Log' : 'View Log'}
                      </button>
                      {onDeleteAttachment && (
                        <button
                          type="button"
                          onClick={() => onDeleteAttachment(att.id)}
                          aria-label={`Remove ${att.name}`}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <pre className="max-h-60 overflow-auto border-t border-slate-200 bg-navy-950 p-3.5 font-mono text-xs leading-relaxed text-emerald-300">
                      {att.content || 'Empty log file'}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Lightbox Modal for Screenshot Preview */}
      {previewImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${previewImage.name}`}
        >
          <div
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
            onClick={() => setPreviewImage(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[90vh] w-full max-w-4xl overflow-hidden rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3 text-white">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{previewImage.name}</p>
                <p className="text-xs text-slate-400">{formatBytes(previewImage.size)}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Close image preview"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex max-h-[78vh] items-center justify-center overflow-auto bg-slate-950 p-4">
              <img
                src={previewImage.dataUrl}
                alt={previewImage.name}
                className="max-h-[72vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

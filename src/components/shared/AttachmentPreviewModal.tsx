import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Download,
  ExternalLink,
  File as FileIcon,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  Minimize2,
  RotateCcw,
  Table as TableIcon,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SupportingDocument } from '@/dataTypes/nomination';
import { fetchUploadedFile } from '@/services/servicesApi';
import { toast } from '@/components/ui/sonner';
import {
  type AttachmentFileCategory,
  buildAttachmentDownloadCandidates,
  canDownloadAttachment,
  downloadAttachmentDocument,
  formatAttachmentSize,
  getAttachmentBadgeLabel,
  getAttachmentCategory,
  parseCsvContent,
  type ParsedCsvResult,
  resolvePreviewMimeType,
} from '@/lib/attachmentUtils';

export interface AttachmentPreviewModalProps {
  file: SupportingDocument | null;
  onClose: () => void;
  usePortal?: boolean;
}

const MAX_TEXT_PREVIEW_CHARS = 500_000;
const MAX_CSV_PREVIEW_ROWS = 500;

const getCategoryIcon = (category: AttachmentFileCategory) => {
  switch (category) {
    case 'pdf':
      return <FileText className="w-5 h-5 text-rose-600 shrink-0" />;
    case 'image':
      return <ImageIcon className="w-5 h-5 text-sky-600 shrink-0" />;
    case 'csv':
      return <TableIcon className="w-5 h-5 text-emerald-600 shrink-0" />;
    case 'text':
      return <FileText className="w-5 h-5 text-slate-600 shrink-0" />;
    case 'word':
      return <FileText className="w-5 h-5 text-blue-600 shrink-0" />;
    case 'excel':
      return <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />;
    default:
      return <FileIcon className="w-5 h-5 text-slate-500 shrink-0" />;
  }
};

const readBlobHeadText = async (blob: Blob, bytes = 1024): Promise<string> => {
  try {
    return await blob.slice(0, bytes).text();
  } catch {
    return '';
  }
};

const extractBlobError = async (blob: Blob): Promise<string | null> => {
  const mime = (blob.type || '').toLowerCase();
  const head = await readBlobHeadText(blob, 2048);
  const trimmedHead = head.trim();
  const lowerHead = trimmedHead.toLowerCase();

  if (
    mime.includes('text/html') ||
    lowerHead.startsWith('<!doctype html') ||
    lowerHead.startsWith('<html')
  ) {
    return 'The attachment file is unavailable or returned an invalid server response.';
  }

  if (mime.includes('application/json') || (trimmedHead.startsWith('{') && trimmedHead.endsWith('}'))) {
    try {
      const fullText = blob.size <= 65536 ? await blob.text() : head;
      const parsed = JSON.parse(fullText) as Record<string, unknown>;
      const msg = parsed.message ?? parsed.Message ?? parsed.error ?? parsed.Error;
      if (typeof msg === 'string' && msg.trim()) {
        return msg.trim();
      }
    } catch {
      // Ignore if not valid JSON error payload
    }
  }

  return null;
};

interface FallbackCardProps {
  icon: React.ReactNode;
  iconBgClass: string;
  title: string;
  description: string;
  file: SupportingDocument;
  fileSizeBytes: number;
  canDownload: boolean;
  onDownload: () => void;
  downloadLabel: string;
}

const PreviewFallbackCard: React.FC<FallbackCardProps> = ({
  icon,
  iconBgClass,
  title,
  description,
  file,
  fileSizeBytes,
  canDownload,
  onDownload,
  downloadLabel,
}) => (
  <div className="w-full max-w-md mx-auto p-6 sm:p-8 bg-white rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
    <div
      className={`mx-auto w-16 h-16 rounded-2xl border flex items-center justify-center shadow-xs ${iconBgClass}`}
    >
      {icon}
    </div>
    <div className="space-y-1.5">
      <h4 className="text-base font-bold text-slate-900">{title}</h4>
      <p className="text-xs text-slate-500 leading-relaxed">{description}</p>
    </div>
    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left flex items-center justify-between text-xs">
      <span className="font-semibold text-slate-800 truncate pr-2" title={file.name}>
        {file.name}
      </span>
      <span className="text-slate-400 font-mono text-[11px] shrink-0">
        {formatAttachmentSize(fileSizeBytes)}
      </span>
    </div>
    {canDownload && (
      <button
        type="button"
        onClick={onDownload}
        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#08805e] hover:bg-[#06664b] active:bg-[#05553e] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
      >
        <Download className="w-4 h-4" />
        {downloadLabel}
      </button>
    )}
  </div>
);

interface CsvPreviewPaneProps {
  parsedCsv: ParsedCsvResult;
}

const CsvPreviewPane: React.FC<CsvPreviewPaneProps> = ({ parsedCsv }) => {
  const { rows, maxCols } = parsedCsv;

  if (rows.length === 0 || maxCols === 0) {
    return (
      <div className="w-full max-w-md mx-auto p-6 bg-white rounded-2xl border border-slate-200 shadow-sm text-center space-y-2">
        <TableIcon className="w-8 h-8 text-slate-400 mx-auto" />
        <h4 className="text-sm font-bold text-slate-800">Empty CSV File</h4>
        <p className="text-xs text-slate-500">This CSV file contains no rows or tabular values.</p>
      </div>
    );
  }

  const headerRow = rows[0] || [];
  const dataRows = rows.slice(1);
  const isTruncated = dataRows.length > MAX_CSV_PREVIEW_ROWS;
  const visibleRows = isTruncated ? dataRows.slice(0, MAX_CSV_PREVIEW_ROWS) : dataRows;

  return (
    <div className="w-full h-full flex flex-col gap-2 min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200 text-[11px] text-slate-600 shrink-0">
        <span className="font-semibold text-slate-700">
          {dataRows.length} {dataRows.length === 1 ? 'row' : 'rows'} &times; {maxCols}{' '}
          {maxCols === 1 ? 'column' : 'columns'}
        </span>
        {isTruncated && (
          <span className="text-amber-700 font-medium">
            Showing first {MAX_CSV_PREVIEW_ROWS} rows. Download the file for all rows.
          </span>
        )}
      </div>

      <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-slate-200 bg-white shadow-xs">
        <table className="w-full border-collapse text-xs text-left">
          <thead className="sticky top-0 z-10 bg-slate-100 border-b border-slate-200 text-slate-700">
            <tr>
              <th className="px-3 py-2 font-mono text-[10px] font-semibold text-slate-500 border-r border-slate-200 w-10 text-right select-none">
                #
              </th>
              {Array.from({ length: maxCols }, (_, colIdx) => {
                const heading = headerRow[colIdx]?.trim() || `Column ${colIdx + 1}`;
                return (
                  <th
                    key={colIdx}
                    className="px-3 py-2 font-semibold text-slate-800 border-r border-slate-200 last:border-r-0 whitespace-nowrap"
                  >
                    {heading}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {visibleRows.length === 0 ? (
              <tr>
                <td
                  colSpan={maxCols + 1}
                  className="px-4 py-6 text-center text-xs text-slate-400 italic"
                >
                  Header row only (no data rows).
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIdx) => (
                <tr key={rowIdx} className="even:bg-slate-50/50 hover:bg-emerald-50/40 transition-colors">
                  <td className="px-3 py-1.5 font-mono text-[10px] text-slate-400 border-r border-slate-100 text-right select-none">
                    {rowIdx + 1}
                  </td>
                  {Array.from({ length: maxCols }, (_, colIdx) => (
                    <td
                      key={colIdx}
                      className="px-3 py-1.5 text-slate-700 border-r border-slate-100 last:border-r-0 max-w-xs whitespace-pre-wrap break-words align-top"
                    >
                      {row[colIdx] ?? ''}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

interface TextPreviewPaneProps {
  textContent: string;
  isTruncated: boolean;
}

const TextPreviewPane: React.FC<TextPreviewPaneProps> = ({ textContent, isTruncated }) => {
  if (!textContent) {
    return (
      <div className="w-full max-w-md mx-auto p-6 bg-white rounded-2xl border border-slate-200 shadow-sm text-center space-y-2">
        <FileText className="w-8 h-8 text-slate-400 mx-auto" />
        <h4 className="text-sm font-bold text-slate-800">Empty Text File</h4>
        <p className="text-xs text-slate-500">This text file contains no characters.</p>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-2 min-h-0">
      {isTruncated && (
        <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-800 font-medium shrink-0">
          Preview is truncated to the first {MAX_TEXT_PREVIEW_CHARS.toLocaleString()} characters. Download the file to read the complete document.
        </div>
      )}
      <pre className="flex-1 min-h-0 w-full overflow-auto rounded-xl border border-slate-200 bg-white p-4 sm:p-5 font-mono text-xs text-slate-800 whitespace-pre-wrap break-words leading-relaxed shadow-xs select-text">
        {textContent}
      </pre>
    </div>
  );
};

export const AttachmentPreviewModal: React.FC<AttachmentPreviewModalProps> = ({
  file,
  onClose,
  usePortal = true,
}) => {
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [resolvedMime, setResolvedMime] = useState<string>('');
  const [resolvedSize, setResolvedSize] = useState<number>(0);
  const [textContent, setTextContent] = useState<string>('');
  const [isTextTruncated, setIsTextTruncated] = useState<boolean>(false);
  const [parsedCsv, setParsedCsv] = useState<ParsedCsvResult | null>(null);
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  useEffect(() => {
    if (!file) {
      setObjectUrl('');
      setResolvedMime('');
      setResolvedSize(0);
      setTextContent('');
      setIsTextTruncated(false);
      setParsedCsv(null);
      setIsLoadingPreview(false);
      setPreviewError(null);
      return;
    }

    let urlToRevoke = '';
    let isCancelled = false;

    setObjectUrl('');
    setResolvedMime('');
    setResolvedSize(file.size || 0);
    setTextContent('');
    setIsTextTruncated(false);
    setParsedCsv(null);
    setPreviewError(null);
    setZoom(100);

    const resolveBlobSource = async (): Promise<Blob> => {
      if (file.rawFile) {
        return file.rawFile;
      }

      if (file.dataUrl?.trim()) {
        const res = await fetch(file.dataUrl.trim());
        return await res.blob();
      }

      const rawUrl = (file.url || '').trim();
      if (!file.fileNameGUID && (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:'))) {
        const res = await fetch(rawUrl);
        return await res.blob();
      }

      const { primaryIdentifier, fallbacks } = buildAttachmentDownloadCandidates(file);
      if (!primaryIdentifier) {
        throw new Error('Attachment file information is missing.');
      }

      return await fetchUploadedFile(primaryIdentifier, fallbacks);
    };

    const loadFile = async () => {
      setIsLoadingPreview(true);
      try {
        const rawBlob = await resolveBlobSource();
        if (isCancelled) return;

        const mime = resolvePreviewMimeType(file, rawBlob.type);
        const category = getAttachmentCategory(file, mime || rawBlob.type);
        const isTextOrCsv = category === 'text' || category === 'csv';

        if (!isTextOrCsv && rawBlob.size === 0) {
          throw new Error('The attachment file is empty and cannot be previewed.');
        }

        if (!file.rawFile) {
          const blobError = await extractBlobError(rawBlob);
          if (isCancelled) return;
          if (blobError) {
            throw new Error(blobError);
          }
        }

        if (category === 'pdf') {
          const head = await readBlobHeadText(rawBlob, 1024);
          if (isCancelled) return;
          if (!head.includes('%PDF-')) {
            throw new Error('Invalid or corrupted PDF file format.');
          }
        }

        const effectiveSize = rawBlob.size > 0 ? rawBlob.size : file.size || 0;
        const typedBlob =
          mime && rawBlob.type !== mime ? new Blob([rawBlob], { type: mime }) : rawBlob;

        if (isTextOrCsv) {
          const rawText = (await typedBlob.text()).replace(/^\uFEFF/, '');
          if (isCancelled) return;

          if (rawText.slice(0, 8192).includes('\u0000')) {
            throw new Error(
              `Unable to render "${file.name}" because the file appears to contain binary data.`
            );
          }

          if (category === 'csv') {
            setParsedCsv(parseCsvContent(rawText));
          } else {
            const truncated = rawText.length > MAX_TEXT_PREVIEW_CHARS;
            setIsTextTruncated(truncated);
            setTextContent(
              truncated ? rawText.slice(0, MAX_TEXT_PREVIEW_CHARS) : rawText
            );
          }
        }

        urlToRevoke = URL.createObjectURL(typedBlob);
        setResolvedMime(mime);
        setResolvedSize(effectiveSize);
        setObjectUrl(urlToRevoke);
      } catch (error) {
        if (!isCancelled) {
          console.error('Failed to load attachment preview:', error);
          const message =
            error instanceof Error && error.message
              ? error.message
              : 'Unable to load attachment preview.';
          setPreviewError(message);
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingPreview(false);
        }
      }
    };

    void loadFile();

    return () => {
      isCancelled = true;
      if (urlToRevoke) {
        URL.revokeObjectURL(urlToRevoke);
      }
    };
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [file, onClose]);

  if (!file || typeof document === 'undefined') return null;

  const category = getAttachmentCategory(file, resolvedMime);
  const badgeLabel = getAttachmentBadgeLabel(file, resolvedMime);
  const canDownload = Boolean(objectUrl || canDownloadAttachment(file));
  const canOpenExternal =
    Boolean(objectUrl) &&
    !previewError &&
    (category === 'pdf' || category === 'image' || category === 'text');

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 25, 300));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 25, 50));
  const handleResetZoom = () => setZoom(100);

  const handleDownload = async () => {
    try {
      await downloadAttachmentDocument(file);
    } catch (error) {
      if (objectUrl) {
        const link = document.createElement('a');
        link.href = objectUrl;
        link.download = file.name || 'attachment';
        document.body.appendChild(link);
        link.click();
        link.remove();
        return;
      }
      toast.error(error instanceof Error ? error.message : 'Unable to download file.');
    }
  };

  const handleOpenInNewTab = () => {
    if (!objectUrl) return;
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
  };

  const renderPreviewBody = () => {
    if (isLoadingPreview) {
      return (
        <div className="flex flex-col items-center justify-center gap-3 text-slate-500 p-8">
          <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
          <span className="text-xs font-medium text-slate-600">
            Loading attachment preview...
          </span>
        </div>
      );
    }

    if (previewError) {
      return (
        <PreviewFallbackCard
          icon={<AlertCircle className="w-8 h-8 text-rose-600" />}
          iconBgClass="bg-rose-50 border-rose-100"
          title="Unable to Preview Attachment"
          description={previewError}
          file={file}
          fileSizeBytes={resolvedSize}
          canDownload={canDownload}
          onDownload={handleDownload}
          downloadLabel="Download File"
        />
      );
    }

    if (category === 'pdf') {
      if (!objectUrl) {
        return (
          <div className="p-8 text-center text-slate-400 text-xs">Preview unavailable.</div>
        );
      }
      return (
        <iframe
          src={`${objectUrl}#toolbar=1&navpanes=0`}
          title={file.name}
          className="w-full h-full rounded-xl border border-slate-200 bg-white shadow-sm"
        />
      );
    }

    if (category === 'image') {
      if (!objectUrl) {
        return (
          <div className="p-8 text-center text-slate-400 text-xs">Preview unavailable.</div>
        );
      }
      return (
        <div className="w-full h-full flex items-center justify-center overflow-auto p-2">
          <div
            className="transition-transform duration-150 ease-out flex items-center justify-center"
            style={{
              transform: `scale(${zoom / 100})`,
              transformOrigin: 'center center',
            }}
          >
            <img
              src={objectUrl}
              alt={file.name}
              onError={() => setPreviewError('The image file is invalid or could not be rendered.')}
              className="max-w-full max-h-[72vh] object-contain rounded-xl shadow-md border border-slate-200/80 bg-white"
            />
          </div>
        </div>
      );
    }

    if (category === 'csv' && parsedCsv) {
      return <CsvPreviewPane parsedCsv={parsedCsv} />;
    }

    if (category === 'text') {
      return <TextPreviewPane textContent={textContent} isTruncated={isTextTruncated} />;
    }

    if (category === 'word') {
      return (
        <PreviewFallbackCard
          icon={<FileText className="w-8 h-8 text-blue-600" />}
          iconBgClass="bg-blue-50 border-blue-100"
          title="Microsoft Word Document"
          description="Word documents (.doc, .docx) cannot be previewed directly in the browser. You can download the document to inspect it locally."
          file={file}
          fileSizeBytes={resolvedSize}
          canDownload={canDownload}
          onDownload={handleDownload}
          downloadLabel="Download Document"
        />
      );
    }

    if (category === 'excel') {
      return (
        <PreviewFallbackCard
          icon={<FileSpreadsheet className="w-8 h-8 text-emerald-600" />}
          iconBgClass="bg-emerald-50 border-emerald-100"
          title="Excel Spreadsheet"
          description="Excel spreadsheets (.xls, .xlsx) cannot be previewed directly in the browser. You can download the full spreadsheet to open in Microsoft Excel or your preferred viewer."
          file={file}
          fileSizeBytes={resolvedSize}
          canDownload={canDownload}
          onDownload={handleDownload}
          downloadLabel="Download Spreadsheet"
        />
      );
    }

    return (
      <PreviewFallbackCard
        icon={<FileIcon className="w-8 h-8 text-slate-600" />}
        iconBgClass="bg-slate-100 border-slate-200"
        title="Preview Not Supported"
        description="Browser preview is not supported for this file format. You can download the file to inspect it on your device."
        file={file}
        fileSizeBytes={resolvedSize}
        canDownload={canDownload}
        onDownload={handleDownload}
        downloadLabel="Download File"
      />
    );
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      className="fixed inset-0 z-[80] pointer-events-auto flex items-center justify-center p-2.5 sm:p-5 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        className={`bg-white rounded-2xl border border-slate-200/80 shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          isFullscreen
            ? 'w-[98vw] h-[96vh]'
            : 'w-full max-w-4xl h-[90vh] sm:h-[88vh] max-h-[840px]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200/70 shrink-0">
              {getCategoryIcon(category)}
            </div>
            <div className="min-w-0">
              <h3
                id="preview-modal-title"
                className="text-sm font-bold text-slate-800 truncate"
                title={file.name}
              >
                {file.name}
              </h3>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-medium flex-wrap">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px]">
                  {badgeLabel}
                </span>
                <span>&bull;</span>
                <span className="font-mono text-slate-500">
                  {formatAttachmentSize(resolvedSize)}
                </span>
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1.5 shrink-0">
            {category === 'image' && objectUrl && !previewError && !isLoadingPreview && (
              <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 mr-1">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  disabled={zoom <= 50}
                  className="p-1 rounded hover:bg-slate-200/70 disabled:opacity-40 transition cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="w-10 text-center font-mono text-[11px] font-semibold text-slate-700">
                  {zoom}%
                </span>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  disabled={zoom >= 300}
                  className="p-1 rounded hover:bg-slate-200/70 disabled:opacity-40 transition cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  className="p-1 rounded hover:bg-slate-200/70 transition cursor-pointer ml-0.5"
                  title="Reset Zoom (100%)"
                >
                  <RotateCcw className="w-3 h-3 text-slate-500" />
                </button>
              </div>
            )}

            {canOpenExternal && (
              <button
                type="button"
                onClick={handleOpenInNewTab}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                title="Open in new window"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            )}

            {canDownload && (
              <button
                type="button"
                onClick={handleDownload}
                className="p-2 rounded-lg text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition cursor-pointer"
                title="Download file"
              >
                <Download className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen((prev) => !prev)}
              className="hidden sm:inline-flex p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
              title={isFullscreen ? 'Restore standard size' : 'Expand full size'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer ml-1"
              title="Close preview (Esc)"
              aria-label="Close preview"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 bg-slate-50/60 p-3 sm:p-5 overflow-auto flex items-center justify-center min-h-0">
          {renderPreviewBody()}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-between gap-3 text-xs text-slate-500 shrink-0">
          <div className="min-w-0 flex-1">
            <span className="font-medium text-slate-700 truncate block" title={file.name}>
              {file.name}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {canDownload && (
              <button
                type="button"
                onClick={handleDownload}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium text-xs transition cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return usePortal ? createPortal(modalContent, document.body) : modalContent;
};

export default AttachmentPreviewModal;

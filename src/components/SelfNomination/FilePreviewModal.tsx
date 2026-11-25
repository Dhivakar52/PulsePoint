import React, { useState, useEffect } from 'react';
import {
  X,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  File as FileIcon,
  Maximize2,
  Minimize2,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import type { SupportingDocument } from '@/dataTypes/nomination';
import { downloadUploadedFile, fetchUploadedFile } from '@/services/servicesApi';
import { toast } from '@/components/ui/sonner';

export interface FilePreviewModalProps {
  file: SupportingDocument | null;
  onClose: () => void;
}

type FileCategory = 'pdf' | 'image' | 'word' | 'excel' | 'other';

const getFileCategory = (fileName: string, mimeType?: string): FileCategory => {
  const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
  const mime = (mimeType || '').toLowerCase().trim();

  if (ext === 'pdf' || mime === 'application/pdf' || mime === 'pdf') {
    return 'pdf';
  }
  if (
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(ext) ||
    ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(mime) ||
    mime.startsWith('image/')
  ) {
    return 'image';
  }
  if (
    ['doc', 'docx'].includes(ext) ||
    ['doc', 'docx'].includes(mime) ||
    mime.includes('word') ||
    mime.includes('officedocument.wordprocessingml')
  ) {
    return 'word';
  }
  if (
    ['xls', 'xlsx', 'csv'].includes(ext) ||
    ['xls', 'xlsx', 'csv'].includes(mime) ||
    mime.includes('excel') ||
    mime.includes('spreadsheetml') ||
    mime === 'text/csv'
  ) {
    return 'excel';
  }
  return 'other';
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const getCategoryIcon = (category: FileCategory) => {
  switch (category) {
    case 'pdf':
      return <FileText className="w-5 h-5 text-rose-600 shrink-0" />;
    case 'image':
      return <ImageIcon className="w-5 h-5 text-sky-600 shrink-0" />;
    case 'word':
      return <FileText className="w-5 h-5 text-blue-600 shrink-0" />;
    case 'excel':
      return <FileSpreadsheet className="w-5 h-5 text-emerald-600 shrink-0" />;
    default:
      return <FileIcon className="w-5 h-5 text-slate-500 shrink-0" />;
  }
};

const getCategoryBadgeLabel = (fileName: string, mimeType?: string): string => {
  const fileExt = fileName.includes('.') ? fileName.split('.').pop()?.toUpperCase() || '' : '';
  const typeExt = mimeType ? mimeType.split('/').pop()?.toUpperCase() || '' : '';
  const ext = fileExt || typeExt || 'FILE';
  const category = getFileCategory(fileName, mimeType);
  switch (category) {
    case 'pdf':
      return 'PDF Document';
    case 'image':
      return `${ext} Image`;
    case 'word':
      return `Word Document (.${ext.toLowerCase()})`;
    case 'excel':
      return ext === 'CSV' ? 'CSV Document' : `Excel Spreadsheet (.${ext.toLowerCase()})`;
    default:
      return `${ext} File`;
  }
};

const buildAttachmentDownloadCandidates = (file: SupportingDocument) => {
  const guid = file.fileNameGUID?.trim() || '';
  const rawPath = (file.url || file.path || '').trim();
  const pathFileName = rawPath ? rawPath.split(/[/\\]/).pop() || '' : '';
  const originalName = file.name?.trim() || '';

  const primaryIdentifier = guid || pathFileName || rawPath || originalName;
  const fallbacks: string[] = [];
  if (guid && guid !== primaryIdentifier) fallbacks.push(guid);
  if (pathFileName && pathFileName !== primaryIdentifier) fallbacks.push(pathFileName);
  if (rawPath && rawPath !== primaryIdentifier) fallbacks.push(rawPath);
  if (originalName && originalName !== primaryIdentifier) fallbacks.push(originalName);

  if (primaryIdentifier && !primaryIdentifier.includes('.') && originalName.includes('.')) {
    const ext = originalName.split('.').pop()?.trim();
    if (ext) fallbacks.push(`${primaryIdentifier}.${ext}`);
  }

  return { primaryIdentifier, fallbacks };
};

const resolvePreviewMimeType = (fileName: string, fileType?: string, blobType?: string): string => {
  const cleanBlobType = (blobType || '').toLowerCase().trim();
  if (cleanBlobType && cleanBlobType !== 'application/octet-stream') {
    return cleanBlobType;
  }
  const ext = fileName.includes('.') ? fileName.split('.').pop()?.toLowerCase() || '' : '';
  const typeToken = (fileType || '').toLowerCase().trim();
  if (typeToken.includes('/')) return typeToken;
  const effectiveExt = ext || typeToken;
  const mimeMap: Record<string, string> = {
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp',
    svg: 'image/svg+xml',
    bmp: 'image/bmp',
  };
  return mimeMap[effectiveExt] || cleanBlobType;
};

export const FilePreviewModal: React.FC<FilePreviewModalProps> = ({ file, onClose }) => {
  const [objectUrl, setObjectUrl] = useState<string>('');
  const [isLoadingPreview, setIsLoadingPreview] = useState<boolean>(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(100);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Manage object URL lifecycle to prevent memory leaks
  useEffect(() => {
    if (!file) {
      setObjectUrl('');
      setIsLoadingPreview(false);
      setPreviewError(null);
      return;
    }

    let urlToRevoke = '';
    let isCancelled = false;
    setObjectUrl('');
    setPreviewError(null);

    const loadFile = async () => {
      if (file.rawFile) {
        try {
          urlToRevoke = URL.createObjectURL(file.rawFile);
          setObjectUrl(urlToRevoke);
        } catch (error) {
          console.error('Failed to create object URL for file:', error);
          const fallbackUrl = file.dataUrl || file.url || '';
          if (fallbackUrl) {
            setObjectUrl(fallbackUrl);
          } else {
            setPreviewError('Unable to load file preview.');
          }
        }
        return;
      }

      if (file.dataUrl) {
        setObjectUrl(file.dataUrl);
        return;
      }

      const rawUrl = (file.url || '').trim();
      if (!file.fileNameGUID && (rawUrl.startsWith('blob:') || rawUrl.startsWith('data:'))) {
        setObjectUrl(rawUrl);
        return;
      }

      const { primaryIdentifier, fallbacks } = buildAttachmentDownloadCandidates(file);
      if (!primaryIdentifier) {
        setPreviewError('Attachment file information is missing.');
        return;
      }

      setIsLoadingPreview(true);
      try {
        const rawBlob = await fetchUploadedFile(primaryIdentifier, fallbacks);
        if (isCancelled) return;
        const resolvedMime = resolvePreviewMimeType(file.name, file.type, rawBlob.type);
        const previewBlob =
          resolvedMime && rawBlob.type !== resolvedMime
            ? new Blob([rawBlob], { type: resolvedMime })
            : rawBlob;
        urlToRevoke = URL.createObjectURL(previewBlob);
        setObjectUrl(urlToRevoke);
      } catch (error) {
        if (!isCancelled) {
          console.error('Failed to fetch uploaded file preview:', error);
          const message = error instanceof Error ? error.message : 'Unable to load file preview.';
          setPreviewError(message);
          toast.error(message);
        }
      } finally {
        if (!isCancelled) {
          setIsLoadingPreview(false);
        }
      }
    };
    void loadFile();

    // Reset zoom & fullscreen on new file
    setZoom(100);

    return () => {
      isCancelled = true;
      if (urlToRevoke) {
        URL.revokeObjectURL(urlToRevoke);
      }
    };
  }, [file]);

  // Handle ESC key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!file) return null;

  const category = getFileCategory(file.name, file.type);
  const badgeLabel = getCategoryBadgeLabel(file.name, file.type);
  const { primaryIdentifier: downloadPrimaryIdentifier, fallbacks: downloadFallbacks } =
    buildAttachmentDownloadCandidates(file);
  const canDownload = Boolean(objectUrl || downloadPrimaryIdentifier);

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 25, 300));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 25, 50));
  const handleResetZoom = () => setZoom(100);

  const handleDownload = async () => {
    if (downloadPrimaryIdentifier && !file.rawFile && !file.dataUrl) {
      try {
        await downloadUploadedFile(
          downloadPrimaryIdentifier,
          file.name || downloadPrimaryIdentifier,
          downloadFallbacks
        );
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Unable to download file.');
      }
      return;
    }
    if (!objectUrl) return;
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleOpenInNewTab = () => {
    if (!objectUrl) return;
    window.open(objectUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200"
      onClick={onClose}
    >
      <div
        className={`bg-white rounded-2xl border border-slate-200/80 shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          isFullscreen
            ? 'w-[98vw] h-[96vh]'
            : 'w-full max-w-4xl h-[88vh] max-h-[820px]'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-3 bg-white shrink-0">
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
              <div className="flex items-center gap-2 mt-0.5 text-[11px] text-slate-500 font-medium">
                <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-mono text-[10px]">
                  {badgeLabel}
                </span>
                <span>&bull;</span>
                <span className="font-mono text-slate-500">{formatFileSize(file.size)}</span>
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Image Zoom Controls */}
            {category === 'image' && objectUrl && !previewError && (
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

            {/* Open in new tab (PDF/Image) */}
            {(category === 'pdf' || category === 'image') && objectUrl && (
              <button
                type="button"
                onClick={handleOpenInNewTab}
                className="p-2 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition cursor-pointer"
                title="Open in new window"
              >
                <ExternalLink className="w-4 h-4" />
              </button>
            )}

            {/* Download Button */}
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

            {/* Toggle Fullscreen */}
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

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer ml-1"
              title="Close preview (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 bg-slate-50/60 p-4 sm:p-6 overflow-auto flex items-center justify-center min-h-0">
          {/* PDF Preview */}
          {category === 'pdf' && (
            <div className="w-full h-full flex flex-col items-center justify-center">
              {previewError ? (
                <div className="w-full max-w-md mx-auto p-6 sm:p-8 bg-white rounded-2xl border border-rose-200 shadow-md text-center space-y-4">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
                    <AlertCircle className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-base font-bold text-slate-900">Unable to Preview File</h4>
                    <p className="text-xs text-slate-500 leading-relaxed">{previewError}</p>
                  </div>
                  {canDownload && (
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#08805e] hover:bg-[#06664b] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Download File
                    </button>
                  )}
                </div>
              ) : objectUrl ? (
                <iframe
                  src={`${objectUrl}#toolbar=1&navpanes=0`}
                  title={file.name}
                  className="w-full h-full rounded-xl border border-slate-200 bg-white shadow-sm"
                />
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  {isLoadingPreview ? 'Preparing PDF preview...' : 'Preview unavailable.'}
                </div>
              )}
            </div>
          )}

          {/* Image Preview with Interactive Zoom & Pan */}
          {category === 'image' && (
            <div className="w-full h-full flex items-center justify-center overflow-auto p-2">
              {previewError ? (
                <div className="w-full max-w-md mx-auto p-6 sm:p-8 bg-white rounded-2xl border border-rose-200 shadow-md text-center space-y-4">
                  <div className="mx-auto w-14 h-14 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600">
                    <AlertCircle className="w-7 h-7" />
                  </div>
                  <div className="space-y-1.5">
                    <h4 className="text-base font-bold text-slate-900">Unable to Preview Image</h4>
                    <p className="text-xs text-slate-500 leading-relaxed">{previewError}</p>
                  </div>
                  {canDownload && (
                    <button
                      type="button"
                      onClick={handleDownload}
                      className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#08805e] hover:bg-[#06664b] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      Download Image
                    </button>
                  )}
                </div>
              ) : objectUrl ? (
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
                    onError={() => setPreviewError('The image file could not be rendered.')}
                    className="max-w-full max-h-[72vh] object-contain rounded-xl shadow-md border border-slate-200/80 bg-white"
                  />
                </div>
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  {isLoadingPreview ? 'Loading image preview...' : 'Preview unavailable.'}
                </div>
              )}
            </div>
          )}

          {/* Word Document (DOC / DOCX) Fallback */}
          {category === 'word' && (
            <div className="w-full max-w-md mx-auto p-6 sm:p-8 bg-white rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
                <FileText className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-slate-900">
                  Microsoft Word Document
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Word documents (.doc, .docx) cannot be previewed directly in the browser without third-party cloud conversion. You can download and inspect the document locally.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 truncate pr-2">
                  {file.name}
                </span>
                <span className="text-slate-400 font-mono text-[11px] shrink-0">
                  {formatFileSize(file.size)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#08805e] hover:bg-[#06664b] active:bg-[#05553e] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Document
              </button>
            </div>
          )}

          {/* Excel / Spreadsheet (XLS / XLSX / CSV) Fallback */}
          {category === 'excel' && (
            <div className="w-full max-w-md mx-auto p-6 sm:p-8 bg-white rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-xs">
                <FileSpreadsheet className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-slate-900">
                  Spreadsheet File
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Spreadsheet files (.xls, .xlsx, .csv) cannot be rendered directly in the browser. You can download the full spreadsheet to open in Microsoft Excel or your preferred viewer.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 truncate pr-2">
                  {file.name}
                </span>
                <span className="text-slate-400 font-mono text-[11px] shrink-0">
                  {formatFileSize(file.size)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#08805e] hover:bg-[#06664b] active:bg-[#05553e] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download Spreadsheet
              </button>
            </div>
          )}

          {/* Other / Unsupported Fallback */}
          {category === 'other' && (
            <div className="w-full max-w-md mx-auto p-6 sm:p-8 bg-white rounded-2xl border border-slate-200 shadow-md text-center space-y-4">
              <div className="mx-auto w-16 h-16 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shadow-xs">
                <FileIcon className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h4 className="text-base font-bold text-slate-900">
                  Document Preview
                </h4>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Browser preview is not supported for this file format. You can download the file to inspect it on your device.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 truncate pr-2">
                  {file.name}
                </span>
                <span className="text-slate-400 font-mono text-[11px] shrink-0">
                  {formatFileSize(file.size)}
                </span>
              </div>

              <button
                type="button"
                onClick={handleDownload}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#08805e] hover:bg-[#06664b] active:bg-[#05553e] text-white font-semibold text-xs shadow-sm transition cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download File
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-slate-100 bg-white flex items-center justify-between text-xs text-slate-500 shrink-0">
          <div className="flex items-center gap-2">
            <span className="font-medium text-slate-700">{file.name}</span>
          </div>

          <div className="flex items-center gap-2">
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
};

export default FilePreviewModal;

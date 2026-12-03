import React from 'react';
import { Download, Eye } from 'lucide-react';
import type { SupportingDocument } from '@/dataTypes/nomination';

export type AttachmentListVariant =
  | 'supporting'
  | 'decision-approved'
  | 'decision-rejected'
  | 'clarification'
  | 'reassignment'
  | 'timeline';

export interface AttachmentItemListProps {
  files: SupportingDocument[];
  keyPrefix: string;
  downloadingFileKeys: Record<string, boolean>;
  onPreview: (file: SupportingDocument) => void;
  onDownload: (file: SupportingDocument, index: number) => void;
  variant?: AttachmentListVariant;
}

const VARIANT_STYLES: Record<
  AttachmentListVariant,
  {
    gridClass: string;
    cardClass: string;
    compactButtons: boolean;
    iconNode: React.ReactNode;
    sizeFormat: 'supporting' | 'compact';
  }
> = {
  supporting: {
    gridClass: 'grid gap-2 sm:grid-cols-2',
    cardClass: 'p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50',
    compactButtons: false,
    iconNode: (
      <div className="w-7 h-7 rounded bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs flex-shrink-0 group-hover:bg-blue-100 transition">
        <i className="fa-regular fa-file-lines"></i>
      </div>
    ),
    sizeFormat: 'supporting',
  },
  'decision-approved': {
    gridClass: 'grid gap-1.5 sm:grid-cols-2',
    cardClass: 'p-1.5 rounded bg-white border border-emerald-200 shadow-2xs',
    compactButtons: false,
    iconNode: <i className="fa-regular fa-file-lines shrink-0 text-emerald-600"></i>,
    sizeFormat: 'supporting',
  },
  'decision-rejected': {
    gridClass: 'grid gap-1.5 sm:grid-cols-2',
    cardClass: 'p-1.5 rounded bg-white border border-rose-200 shadow-2xs',
    compactButtons: false,
    iconNode: <i className="fa-regular fa-file-lines shrink-0 text-rose-600"></i>,
    sizeFormat: 'supporting',
  },
  clarification: {
    gridClass: 'grid gap-1.5 sm:grid-cols-2',
    cardClass: 'p-1.5 rounded bg-slate-50 border border-slate-200',
    compactButtons: true,
    iconNode: <i className="fa-regular fa-file text-amber-600 shrink-0"></i>,
    sizeFormat: 'compact',
  },
  reassignment: {
    gridClass: 'grid gap-1.5 sm:grid-cols-2',
    cardClass: 'p-1.5 rounded bg-slate-50 border border-slate-200',
    compactButtons: true,
    iconNode: <i className="fa-regular fa-file text-indigo-600 shrink-0"></i>,
    sizeFormat: 'compact',
  },
  timeline: {
    gridClass: 'grid gap-1.5 grid-cols-1',
    cardClass: 'p-1.5 rounded bg-white border border-slate-200 shadow-2xs',
    compactButtons: true,
    iconNode: <i className="fa-regular fa-file text-slate-500 shrink-0"></i>,
    sizeFormat: 'compact',
  },
};

export const AttachmentItemList: React.FC<AttachmentItemListProps> = ({
  files,
  keyPrefix,
  downloadingFileKeys,
  onPreview,
  onDownload,
  variant = 'supporting',
}) => {
  if (!files || files.length === 0) return null;

  const style = VARIANT_STYLES[variant];

  return (
    <div className={style.gridClass}>
      {files.map((file, idx) => {
        const downloadKey = file.id || file.fileNameGUID || `att-${idx}`;
        const isDownloading = Boolean(downloadingFileKeys[downloadKey]);
        const kbLabel = `${((file.size || 0) / 1024).toFixed(1)} KB`;

        return (
          <div
            key={`${keyPrefix}-${downloadKey}-${idx}`}
            className={`flex items-center justify-between text-xs transition ${style.cardClass}`}
          >
            <div
              className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer group"
              onClick={() => !isDownloading && onDownload(file, idx)}
              title={`Click to download ${file.name}`}
            >
              {style.iconNode}
              <div className="min-w-0 flex-1">
                <div
                  className={`truncate font-medium text-slate-800 group-hover:text-blue-600 transition underline-offset-2 group-hover:underline ${
                    style.sizeFormat === 'supporting' ? 'font-semibold text-xs' : 'text-[11px]'
                  }`}
                >
                  {file.name}
                </div>
                <div
                  className={`text-slate-400 font-mono ${
                    style.sizeFormat === 'supporting' ? 'text-[10px]' : 'text-[9px]'
                  }`}
                >
                  {kbLabel}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0 ml-2">
              <button
                type="button"
                onClick={() => onPreview(file)}
                className={
                  style.compactButtons
                    ? 'px-1.5 py-0.5 text-[10px] font-medium text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 rounded border border-emerald-200 flex items-center gap-1 transition cursor-pointer'
                    : 'px-2 py-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 rounded border border-emerald-200 flex items-center gap-1 transition cursor-pointer'
                }
                title={`Preview ${file.name}`}
                aria-label={`Preview ${file.name}`}
              >
                <Eye className={style.compactButtons ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                <span>Preview</span>
              </button>

              <button
                type="button"
                disabled={isDownloading}
                onClick={() => onDownload(file, idx)}
                className={
                  style.compactButtons
                    ? 'px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition'
                    : 'px-2.5 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition'
                }
                title={`Download ${file.name}`}
                aria-label={`Download ${file.name}`}
              >
                {isDownloading ? (
                  <>
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                    {!style.compactButtons && <span>Downloading...</span>}
                  </>
                ) : (
                  <>
                    <Download className={style.compactButtons ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
                    {!style.compactButtons && <span>Download</span>}
                  </>
                )}
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default AttachmentItemList;

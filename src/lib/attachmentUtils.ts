import type { SupportingDocument } from '@/dataTypes/nomination';
import {
  MAX_SUPPORTING_FILE_SIZE_BYTES,
  MAX_SUPPORTING_FILE_SIZE_ERROR,
  MAX_SUPPORTING_FILE_SIZE_MB,
} from '@/constants/requestActionConstants';
import { downloadUploadedFile } from '@/services/servicesApi';

export type AttachmentFileCategory =
  | 'pdf'
  | 'image'
  | 'text'
  | 'csv'
  | 'word'
  | 'excel'
  | 'other';

const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico'];
const WORD_EXTENSIONS = ['doc', 'docx'];
const EXCEL_EXTENSIONS = ['xls', 'xlsx'];
const TEXT_EXTENSIONS = ['txt', 'log', 'md'];

const MIME_BY_EXTENSION: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  bmp: 'image/bmp',
  ico: 'image/x-icon',
  txt: 'text/plain',
  log: 'text/plain',
  md: 'text/plain',
  csv: 'text/csv',
};

const extractExtensionFromPath = (value?: string): string => {
  if (!value) return '';
  const clean = value.split('?')[0].split('#')[0].trim();
  const baseName = clean.split(/[/\\]/).pop() || clean;
  if (!baseName.includes('.')) return '';
  const ext = baseName.split('.').pop()?.toLowerCase().trim() || '';
  return /^[a-z0-9]{1,10}$/.test(ext) ? ext : '';
};

export const getAttachmentExtension = (
  file: Pick<SupportingDocument, 'name' | 'type' | 'url' | 'path' | 'downloadUrl' | 'fileNameGUID'>
): string => {
  const fromName = extractExtensionFromPath(file.name);
  if (fromName) return fromName;

  const fromUrl =
    extractExtensionFromPath(file.url) ||
    extractExtensionFromPath(file.path) ||
    extractExtensionFromPath(file.downloadUrl);
  if (fromUrl) return fromUrl;

  const fromGuid = extractExtensionFromPath(file.fileNameGUID);
  if (fromGuid) return fromGuid;

  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType && !rawType.includes('/') && /^[a-z0-9]{1,10}$/.test(rawType)) {
    return rawType;
  }

  return '';
};

export const getAttachmentCategory = (
  file: Pick<SupportingDocument, 'name' | 'type' | 'url' | 'path' | 'downloadUrl' | 'fileNameGUID'>,
  resolvedMime?: string
): AttachmentFileCategory => {
  const ext = getAttachmentExtension(file);
  const mime = (resolvedMime || file.type || '').toLowerCase().trim();

  if (ext === 'pdf' || mime === 'application/pdf' || mime === 'pdf') {
    return 'pdf';
  }
  if (
    IMAGE_EXTENSIONS.includes(ext) ||
    IMAGE_EXTENSIONS.includes(mime) ||
    mime.startsWith('image/')
  ) {
    return 'image';
  }
  if (
    ext === 'csv' ||
    mime === 'csv' ||
    mime === 'text/csv' ||
    mime === 'application/csv'
  ) {
    return 'csv';
  }
  if (
    TEXT_EXTENSIONS.includes(ext) ||
    TEXT_EXTENSIONS.includes(mime) ||
    mime.startsWith('text/plain')
  ) {
    return 'text';
  }
  if (
    WORD_EXTENSIONS.includes(ext) ||
    WORD_EXTENSIONS.includes(mime) ||
    mime.includes('word') ||
    mime.includes('officedocument.wordprocessingml') ||
    mime === 'application/msword'
  ) {
    return 'word';
  }
  if (
    EXCEL_EXTENSIONS.includes(ext) ||
    EXCEL_EXTENSIONS.includes(mime) ||
    mime.includes('spreadsheetml') ||
    mime.includes('ms-excel')
  ) {
    return 'excel';
  }
  return 'other';
};

export const getAttachmentBadgeLabel = (
  file: Pick<SupportingDocument, 'name' | 'type' | 'url' | 'path' | 'downloadUrl' | 'fileNameGUID'>,
  resolvedMime?: string
): string => {
  const ext = getAttachmentExtension(file);
  const typeExt = file.type?.includes('/')
    ? file.type.split('/').pop()?.toUpperCase() || ''
    : file.type?.toUpperCase() || '';
  const displayExt = (ext || typeExt || 'FILE').toUpperCase();
  const category = getAttachmentCategory(file, resolvedMime);

  switch (category) {
    case 'pdf':
      return 'PDF Document';
    case 'image':
      return `${displayExt} Image`;
    case 'csv':
      return 'CSV Table (.csv)';
    case 'text':
      return `Text Document (.${(ext || 'txt').toLowerCase()})`;
    case 'word':
      return `Word Document (.${(ext || 'docx').toLowerCase()})`;
    case 'excel':
      return `Excel Spreadsheet (.${(ext || 'xlsx').toLowerCase()})`;
    default:
      return `${displayExt} File`;
  }
};

export const formatAttachmentSize = (bytes?: number): string => {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes < 0) return '0 B';
  if (bytes === 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const buildAttachmentDownloadCandidates = (file: SupportingDocument) => {
  const guid = file.fileNameGUID?.trim() || '';
  const rawPath = (file.url || file.path || file.downloadUrl || '').trim();
  const safePath = rawPath.startsWith('blob:') || rawPath.startsWith('data:') ? '' : rawPath;
  const pathFileName = safePath ? safePath.split(/[/\\]/).pop() || '' : '';
  const originalName = file.name?.trim() || '';

  const primaryIdentifier = guid || pathFileName || safePath || originalName;
  const fallbacks: string[] = [];
  const pushUnique = (val: string) => {
    if (val && val !== primaryIdentifier && !fallbacks.includes(val)) {
      fallbacks.push(val);
    }
  };

  pushUnique(guid);
  pushUnique(pathFileName);
  pushUnique(safePath);
  pushUnique(originalName);

  const inferredExt =
    extractExtensionFromPath(originalName) || extractExtensionFromPath(pathFileName);
  if (primaryIdentifier && !primaryIdentifier.includes('.') && inferredExt) {
    pushUnique(`${primaryIdentifier}.${inferredExt}`);
  }

  return { primaryIdentifier, fallbacks };
};

export const resolvePreviewMimeType = (
  file: Pick<SupportingDocument, 'name' | 'type' | 'url' | 'path' | 'downloadUrl' | 'fileNameGUID'>,
  blobType?: string
): string => {
  const cleanBlobType = (blobType || '').toLowerCase().trim();
  if (cleanBlobType && cleanBlobType !== 'application/octet-stream') {
    return cleanBlobType;
  }

  const typeToken = (file.type || '').toLowerCase().trim();
  if (typeToken.includes('/') && typeToken !== 'application/octet-stream') {
    return typeToken;
  }

  const ext = getAttachmentExtension(file);
  if (ext && MIME_BY_EXTENSION[ext]) {
    return MIME_BY_EXTENSION[ext];
  }

  return cleanBlobType || typeToken;
};

export const canPreviewAttachment = (file: SupportingDocument): boolean => {
  const rawUrl = (file.url || '').trim();
  const { primaryIdentifier } = buildAttachmentDownloadCandidates(file);
  return Boolean(
    file.rawFile ||
      file.dataUrl?.trim() ||
      rawUrl.startsWith('blob:') ||
      rawUrl.startsWith('data:') ||
      primaryIdentifier
  );
};

export const canDownloadAttachment = (file: SupportingDocument): boolean => {
  return canPreviewAttachment(file);
};

const triggerAnchorDownload = (href: string, fileName: string) => {
  const link = document.createElement('a');
  link.href = href;
  link.download = fileName || 'attachment';
  document.body.appendChild(link);
  link.click();
  link.remove();
};

export const downloadAttachmentDocument = async (file: SupportingDocument): Promise<void> => {
  const { primaryIdentifier, fallbacks } = buildAttachmentDownloadCandidates(file);
  const preferredName = file.name?.trim() || primaryIdentifier || 'attachment';

  if (primaryIdentifier && !file.dataUrl?.startsWith('data:')) {
    const isRemoteGuidOrPath = Boolean(
      file.fileNameGUID?.trim() ||
        (file.url && !file.url.startsWith('blob:') && !file.url.startsWith('data:')) ||
        file.path?.trim() ||
        file.downloadUrl?.trim()
    );
    if (isRemoteGuidOrPath) {
      try {
        await downloadUploadedFile(primaryIdentifier, preferredName, fallbacks);
        return;
      } catch (error) {
        if (file.rawFile) {
          const url = URL.createObjectURL(file.rawFile);
          triggerAnchorDownload(url, preferredName);
          window.setTimeout(() => URL.revokeObjectURL(url), 1000);
          return;
        }
        throw error;
      }
    }
  }

  if (file.rawFile) {
    const url = URL.createObjectURL(file.rawFile);
    triggerAnchorDownload(url, preferredName);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    return;
  }

  if (file.dataUrl) {
    triggerAnchorDownload(file.dataUrl, preferredName);
    return;
  }

  if (file.url && (file.url.startsWith('blob:') || file.url.startsWith('data:'))) {
    triggerAnchorDownload(file.url, preferredName);
    return;
  }

  if (primaryIdentifier) {
    await downloadUploadedFile(primaryIdentifier, preferredName, fallbacks);
    return;
  }

  throw new Error(`No file identifier is available to download ${preferredName}.`);
};

export interface ParsedCsvResult {
  rows: string[][];
  maxCols: number;
}

/**
 * Parses RFC-4180 CSV content into normalized rows handling quoted cells,
 * escaped quotes (""), and embedded newlines.
 */
export const parseCsvContent = (rawText: string): ParsedCsvResult => {
  const text = rawText.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Trim trailing completely empty rows
  while (
    rows.length > 0 &&
    rows[rows.length - 1].length === 1 &&
    rows[rows.length - 1][0] === ''
  ) {
    rows.pop();
  }

  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  return { rows, maxCols };
};

export interface FileSizePartitionResult {
  validFiles: File[];
  oversizedFiles: File[];
  hasOversizedFile: boolean;
}

/**
 * Validates each file individually against the maximum allowed size per file.
 * Oversized files are rejected while valid files in the same selection remain intact.
 */
export const partitionFilesBySize = (
  fileList: FileList | File[],
  maxBytes: number = MAX_SUPPORTING_FILE_SIZE_BYTES
): FileSizePartitionResult => {
  const files = Array.from(fileList);
  const validFiles: File[] = [];
  const oversizedFiles: File[] = [];

  for (const file of files) {
    if (file.size > maxBytes) {
      oversizedFiles.push(file);
    } else {
      validFiles.push(file);
    }
  }

  return {
    validFiles,
    oversizedFiles,
    hasOversizedFile: oversizedFiles.length > 0,
  };
};

export const formatMaxFileSizeError = (
  maxSizeMB: number = MAX_SUPPORTING_FILE_SIZE_MB
): string => {
  return maxSizeMB === MAX_SUPPORTING_FILE_SIZE_MB
    ? MAX_SUPPORTING_FILE_SIZE_ERROR
    : `Each file must not exceed ${maxSizeMB} MB.`;
};

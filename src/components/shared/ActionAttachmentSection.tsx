import React, { useRef, useState } from "react";
import {
  UploadCloud,
  X,
  FileText,
  FileSpreadsheet,
  Image as ImageIcon,
  File as FileIcon,
  Download,
  Eye,
} from "lucide-react";
import type { SupportingDocument } from "@/dataTypes/nomination";
import { toast } from "@/components/ui/sonner";
import { uploadFiles } from "@/services/servicesApi";
import AttachmentPreviewModal from "@/components/shared/AttachmentPreviewModal";
import {
  MAX_SUPPORTING_FILE_SIZE_HELPER,
  MAX_SUPPORTING_FILE_SIZE_MB,
} from "@/constants/requestActionConstants";
import {
  canDownloadAttachment,
  canPreviewAttachment,
  downloadAttachmentDocument,
  formatMaxFileSizeError,
} from "@/lib/attachmentUtils";

export interface ActionAttachmentSectionProps {
  files: SupportingDocument[];
  onChange: (files: SupportingDocument[]) => void;
  onUploadStateChange?: (isUploading: boolean) => void;
  maxFiles?: number;
  maxSizeMB?: number;
  label?: string;
  helperText?: string;
  disabled?: boolean;
}

const ALLOWED_EXTENSIONS = [
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "doc",
  "docx",
  "xls",
  "xlsx",
  "csv",
  "txt",
];

const getFileIcon = (fileName: string) => {
  const ext = fileName.split(".").pop()?.toLowerCase() || "";
  if (ext === "pdf") {
    return <FileText className="w-4 h-4 text-rose-500 shrink-0" />;
  }
  if (["xls", "xlsx", "csv"].includes(ext)) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0" />;
  }
  if (["png", "jpg", "jpeg"].includes(ext)) {
    return <ImageIcon className="w-4 h-4 text-sky-500 shrink-0" />;
  }
  if (["doc", "docx", "txt"].includes(ext)) {
    return <FileText className="w-4 h-4 text-blue-500 shrink-0" />;
  }
  return <FileIcon className="w-4 h-4 text-slate-500 shrink-0" />;
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const ActionAttachmentSection: React.FC<ActionAttachmentSectionProps> = ({
  files,
  onChange,
  onUploadStateChange,
  maxFiles = 4,
  maxSizeMB = MAX_SUPPORTING_FILE_SIZE_MB,
  label = "Supporting Document Attachment",
  helperText = "Optional · PDF, Word, Excel, CSV, Text or Images",
  disabled = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [sizeError, setSizeError] = useState("");
  const [previewDoc, setPreviewDoc] = useState<SupportingDocument | null>(null);

  const validateAndAddFiles = async (selectedFiles: FileList | File[]) => {
    if (disabled || isUploading) return;
    const fileArray = Array.from(selectedFiles);
    if (!fileArray.length) return;

    const maxSizeBytes = maxSizeMB * 1024 * 1024;
    const validFilesToUpload: File[] = [];
    let hasOversizedFile = false;

    for (const file of fileArray) {
      // 1. Check duplicate
      const isDuplicate = files.some(
        (f) => f.name.toLowerCase() === file.name.toLowerCase() && f.size === file.size
      );
      if (isDuplicate) {
        toast.info(`"${file.name}" is already attached.`);
        continue;
      }

      // 2. Check empty file
      if (file.size === 0) {
        toast.error(`"${file.name}" is empty (0 bytes) and cannot be attached.`);
        continue;
      }

      // 3. Check per-file size limit independently
      if (file.size > maxSizeBytes) {
        hasOversizedFile = true;
        continue;
      }

      // 4. Check extension
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        toast.error(
          `Invalid file format for "${file.name}". Supported formats: PDF, Word, Excel, CSV, Text, and Images (PNG, JPG).`
        );
        continue;
      }

      validFilesToUpload.push(file);
    }

    if (hasOversizedFile) {
      const msg = formatMaxFileSizeError(maxSizeMB);
      setSizeError(msg);
      toast.error(msg);
    } else {
      setSizeError("");
    }

    if (!validFilesToUpload.length) return;

    if (files.length + validFilesToUpload.length > maxFiles) {
      toast.error(
        `You can upload a maximum of ${maxFiles} attachments per modal. Current: ${files.length}.`
      );
      return;
    }

    setIsUploading(true);
    onUploadStateChange?.(true);
    try {
      const uploadedFiles = await uploadFiles(validFilesToUpload);
      const newDocs: SupportingDocument[] = uploadedFiles.map((uploadedFile, index) => ({
        id: uploadedFile.fileNameGUID,
        fileNameGUID: uploadedFile.fileNameGUID,
        name: uploadedFile.originalFileName || validFilesToUpload[index].name,
        size: uploadedFile.fileSize || validFilesToUpload[index].size,
        type: uploadedFile.fileType || validFilesToUpload[index].type || "application/octet-stream",
        uploadedAt: new Date().toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
        url: uploadedFile.fileUrl,
        rawFile: validFilesToUpload[index],
      }));
      onChange([...files, ...newDocs]);
      toast.success(
        `Added ${newDocs.length} attachment${newDocs.length > 1 ? "s" : ""}.`
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to upload attachment.");
    } finally {
      setIsUploading(false);
      onUploadStateChange?.(false);
    }
  };

  const handleRemove = (fileId?: string, fileName?: string) => {
    if (disabled) return;
    if (
      previewDoc &&
      ((fileId && previewDoc.id === fileId) || (fileName && previewDoc.name === fileName))
    ) {
      setPreviewDoc(null);
    }
    const filtered = files.filter(
      (f) => (fileId ? f.id !== fileId : f.name !== fileName)
    );
    setSizeError("");
    onChange(filtered);
  };

  const isLimitReached = files.length >= maxFiles;

  return (
    <div className="space-y-2 pt-2 border-t border-slate-100">
      <div className="flex items-center justify-between">
        <label className="block text-xs font-semibold text-slate-700">
          {label}
        </label>
        <span
          className={`text-[11px] font-mono px-2 py-0.5 rounded-full font-medium ${
            isLimitReached
              ? "bg-amber-50 text-amber-700 border border-amber-200"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {files.length}/{maxFiles} files
        </span>
      </div>

      {!isLimitReached && !disabled && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files) {
              validateAndAddFiles(e.dataTransfer.files);
            }
          }}
          onClick={() => fileInputRef.current?.click()}
          className={`p-3.5 border-2 border-dashed rounded-xl flex flex-col items-center justify-center text-center cursor-pointer transition select-none ${
            isDragging
              ? "border-blue-500 bg-blue-50/50"
              : "border-slate-200 hover:border-slate-300 hover:bg-slate-50/70 bg-slate-50/40"
          }`}
        >
          <div className="flex items-center gap-2 text-slate-600">
            <UploadCloud className="w-5 h-5 text-blue-600 shrink-0" />
            <span className="text-xs font-semibold">
              Click to browse or drag &amp; drop files
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {helperText}
            {" · "}
            {maxSizeMB === MAX_SUPPORTING_FILE_SIZE_MB
              ? MAX_SUPPORTING_FILE_SIZE_HELPER
              : `Maximum file size: ${maxSizeMB} MB per file`}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.png,.jpg,.jpeg,.doc,.docx,.xls,.xlsx,.csv,.txt"
            className="hidden"
            disabled={disabled || isUploading}
            onChange={(e) => {
              if (e.target.files) {
                validateAndAddFiles(e.target.files);
              }
              e.target.value = "";
            }}
          />
        </div>
      )}

      {sizeError && (
        <p className="text-[11px] text-rose-600">{sizeError}</p>
      )}

      {files.length > 0 && (
        <div className="grid gap-1.5 pt-1">
          {files.map((file, idx) => (
            <div
              key={file.id || `${file.name}-${idx}`}
              className="px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50/50 flex items-center justify-between text-xs transition shadow-2xs"
            >
              <div className="flex items-center gap-2.5 min-w-0 pr-2">
                {getFileIcon(file.name)}
                <span
                  className="font-medium text-slate-800 truncate"
                  title={file.name}
                >
                  {file.name}
                </span>
                <span className="text-[10px] text-slate-400 font-mono shrink-0">
                  ({formatFileSize(file.size)})
                </span>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {canPreviewAttachment(file) && (
                  <button
                    type="button"
                    onClick={() => setPreviewDoc(file)}
                    className="px-2 py-0.5 rounded-md text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 border border-emerald-200 flex items-center gap-1 text-[11px] font-medium transition cursor-pointer shrink-0"
                    title={`Preview ${file.name}`}
                    aria-label={`Preview ${file.name}`}
                  >
                    <Eye className="w-3 h-3" />
                    <span>Preview</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={!canDownloadAttachment(file)}
                  onClick={async () => {
                    if (!canDownloadAttachment(file)) return;
                    try {
                      await downloadAttachmentDocument(file);
                    } catch (error) {
                      toast.error(error instanceof Error ? error.message : `Unable to download ${file.name}.`);
                    }
                  }}
                  className="w-6 h-6 rounded-md text-slate-400 hover:text-blue-600 hover:bg-blue-50 flex items-center justify-center transition cursor-pointer shrink-0 disabled:cursor-not-allowed disabled:opacity-40"
                  title="Download document"
                  aria-label={`Download ${file.name}`}
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {!disabled && (
                <button
                  type="button"
                  onClick={() => handleRemove(file.id, file.name)}
                  className="w-6 h-6 rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 flex items-center justify-center transition cursor-pointer shrink-0"
                  title="Remove document"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <AttachmentPreviewModal
        file={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
};

export default ActionAttachmentSection;

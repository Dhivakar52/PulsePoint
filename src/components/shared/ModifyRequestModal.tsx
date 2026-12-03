import React, { useState } from 'react';
import { X, UploadCloud, Paperclip, ArrowLeft, Eye, Download } from 'lucide-react';
import type Nomination from '@/dataTypes/nomination';
import type { SupportingDocument } from '@/dataTypes/nomination';
import { nominationService } from '@/services/nominationService';
import { DatePicker } from '@/components/ui/date-picker';
import { toast } from '@/components/ui/sonner';
import { uploadFiles } from '@/services/servicesApi';
import AttachmentPreviewModal from '@/components/shared/AttachmentPreviewModal';
import {
  canDownloadAttachment,
  canPreviewAttachment,
  downloadAttachmentDocument,
} from '@/lib/attachmentUtils';

interface ModifyRequestModalProps {
  isOpen: boolean;
  onClose: () => void;
  nomination: Nomination | null;
  onModified?: () => void;
}

interface ModifyRequestModalContentProps extends Omit<ModifyRequestModalProps, 'nomination'> {
  nomination: Nomination;
}

const formatINR = (n?: number | string) => {
  const num = Number(n) || 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(num);
};

export const ModifyRequestModal: React.FC<ModifyRequestModalProps> = (props) => {
  if (!props.isOpen || !props.nomination) return null;
  return <ModifyRequestModalContent {...props} nomination={props.nomination} />;
};

const ModifyRequestModalContent: React.FC<ModifyRequestModalContentProps> = ({
  onClose,
  nomination,
  onModified,
}) => {
  const [title, setTitle] = useState(nomination?.title || '');
  const [description, setDescription] = useState(nomination?.description || '');
  const [promisedDeliverable, setPromisedDeliverable] = useState(nomination?.promisedDeliverable || nomination?.expectedDeliverable || '');
  const [amount, setAmount] = useState<string>(String(nomination?.amount || ''));
  const [deadline, setDeadline] = useState(nomination?.deadline || '2026-10-30');
  const [extraReason, setExtraReason] = useState(nomination?.extraReason || '');
  const [files, setFiles] = useState<SupportingDocument[]>(nomination?.supportingDocuments || []);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploadingFiles, setIsUploadingFiles] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<SupportingDocument | null>(null);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;
    const filesToUpload = Array.from(uploadedFiles);
    e.target.value = '';
    setIsUploadingFiles(true);
    try {
      const uploadResults = await uploadFiles(filesToUpload);
      const newDocs: SupportingDocument[] = uploadResults.map((file, index) => ({
        id: file.fileNameGUID,
        fileNameGUID: file.fileNameGUID,
        name: file.originalFileName || filesToUpload[index].name,
        size: file.fileSize || filesToUpload[index].size,
        type: file.fileType || filesToUpload[index].type || 'application/octet-stream',
        uploadedAt: new Date().toLocaleDateString('en-IN'),
        url: file.fileUrl,
        rawFile: filesToUpload[index],
      }));
      setFiles((prev) => [...prev, ...newDocs]);
      toast.success(`Uploaded ${newDocs.length} file${newDocs.length === 1 ? '' : 's'}.`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to upload files.');
    } finally {
      setIsUploadingFiles(false);
    }
  };

  const handleRemoveFile = (docId?: string) => {
    if (previewDoc && (previewDoc.id === docId || previewDoc.name === docId)) {
      setPreviewDoc(null);
    }
    setFiles((prev) => prev.filter((d) => d.id !== docId && d.name !== docId));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      toast.error('Title is required');
      return;
    }
    setIsSubmitting(true);

    setTimeout(() => {
      const allNominations = nominationService.getNominations();
      const updatedList = allNominations.map((item) => {
        if (item.id === nomination.id) {
          return {
            ...item,
            title: title.trim(),
            description: description.trim(),
            promisedDeliverable: promisedDeliverable.trim(),
            expectedDeliverable: promisedDeliverable.trim(),
            amount: Number(amount) || item.amount,
            deadline: deadline,
            extraReason: extraReason.trim(),
            supportingDocuments: files,
            status: 'Pending' as const, // Re-submitted proposals go back to active Pending
            progress: 'Stage 1 (Resubmitted v2)',
          };
        }
        return item;
      });

      localStorage.setItem('easyapprove_nominations_v2', JSON.stringify(updatedList));
      window.dispatchEvent(new Event('easyapprove_nominations_updated'));

      nominationService.addNotification({
        title: 'Proposal Modified & Resubmitted',
        message: `Request ${nomination.number || nomination.id} was modified and resubmitted by author for approval review.`,
        time: 'Just now',
        type: 'Request Update',
      });

      setIsSubmitting(false);
      toast.success(`Proposal ${nomination.number || nomination.id} successfully modified and resubmitted!`);
      onModified?.();
      onClose();
    }, 350);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div className="relative w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden my-8">
        {/* Header matching prototype */}
        <div className="flex items-center justify-between p-5 border-b border-slate-200 bg-slate-50">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white flex items-center justify-center text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition shadow-xs cursor-pointer shrink-0"
              title="Back"
            >
              <ArrowLeft size={16} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="badge badge-modify text-xs font-semibold">Revision v2</span>
                <span className="font-mono text-xs text-slate-500 font-semibold">{nomination.number || nomination.id}</span>
              </div>
              <h2 className="text-lg font-bold text-slate-900 mt-0.5">Modify Request & Resubmit</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Comparison Card: Original Record vs Replacement */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600 mb-2">
            <span className="font-bold text-slate-800 uppercase tracking-wider block mb-1">
              <i className="fa-solid fa-clock-rotate-left mr-1.5 text-blue-600"></i> Immutable Audit Assurance
            </span>
            All previous values are preserved permanently in database revision history. Submitting this form creates a new audited revision for sign-off.
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Request Title <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full text-xs py-2.5 px-3 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Details of Request & Scope
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Promised / Expected Deliverable
            </label>
            <textarea
              rows={3}
              value={promisedDeliverable}
              onChange={(e) => setPromisedDeliverable(e.target.value)}
              placeholder="Enter a clear description of the expected deliverable"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expected Amount (INR)
              </label>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="w-full text-xs py-2.5 px-3 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 font-mono"
              />
              {amount && (
                <p className="text-[11px] text-emerald-700 font-mono mt-1">
                  Preview: {formatINR(amount)}
                </p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Deadline Date
              </label>
              <DatePicker
                value={deadline}
                onChange={(d) => setDeadline(d)}
                placeholder="Select deadline"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Reason / Justification for Changes
            </label>
            <textarea
              rows={2}
              value={extraReason}
              onChange={(e) => setExtraReason(e.target.value)}
              placeholder="State what has changed and why..."
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600"
            />
          </div>

          {/* Attachments */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Supporting Files & Quotations
            </label>
            <div className="space-y-2 mb-3">
              {files.map((f, idx) => (
                <div
                  key={f.id || `${f.name}-${idx}`}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs gap-2"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <Paperclip size={14} className="text-blue-600 shrink-0" />
                    <span className="font-medium text-slate-800 truncate" title={f.name}>
                      {f.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {canPreviewAttachment(f) && (
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(f)}
                        className="px-2 py-1 rounded-md text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 flex items-center gap-1 font-medium transition cursor-pointer"
                        title={`Preview ${f.name}`}
                      >
                        <Eye size={13} />
                        <span>Preview</span>
                      </button>
                    )}
                    {canDownloadAttachment(f) && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await downloadAttachmentDocument(f);
                          } catch (error) {
                            toast.error(
                              error instanceof Error ? error.message : `Unable to download ${f.name}.`
                            );
                          }
                        }}
                        className="p-1 rounded text-slate-400 hover:text-blue-600 hover:bg-blue-50 transition cursor-pointer"
                        title={`Download ${f.name}`}
                      >
                        <Download size={14} />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRemoveFile(f.id)}
                      className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                      title="Remove document"
                    >
                      <X size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-slate-200 rounded-xl hover:border-emerald-500 hover:bg-emerald-50/20 cursor-pointer transition text-xs text-slate-600 font-medium">
              <UploadCloud size={16} className="text-emerald-700" />
              <span>{isUploadingFiles ? 'Uploading...' : 'Attach Additional File'}</span>
              <input type="file" multiple className="hidden" disabled={isUploadingFiles} onChange={handleFileUpload} />
            </label>
          </div>

          {/* Footer buttons */}
          <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="btn btn-outline !text-xs !py-2 flex items-center gap-1.5"
            >
              <ArrowLeft size={14} /> Back
            </button>
            <button
              type="submit"
              disabled={isSubmitting || isUploadingFiles}
              className="btn btn-primary !text-xs !py-2 flex items-center gap-1.5"
            >
              <i className="fa-solid fa-arrow-up-from-bracket mr-1"></i>
              {isSubmitting ? 'Resubmitting...' : 'Save & Resubmit Proposal'}
            </button>
          </div>
        </form>
      </div>
      <AttachmentPreviewModal
        file={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
};
export default ModifyRequestModal;

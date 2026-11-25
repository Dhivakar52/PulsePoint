import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Eye,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import layoutLogo from '@/assets/images/layout_logo.png';
import {
  fetchApprovalUsers,
  fetchMyRequests,
  fetchNotificationLog,
  fetchRequests,
} from '@/services/servicesApi';
import {
  NOTIFICATION_REASONS,
  renderRequestNotificationEmail,
} from '@/templates/email/requestNotificationEmailTemplate';

export type EmailPreviewType =
  | 'Approve Request'
  | 'Request Approved'
  | 'Request Rejected'
  | 'Clarification Required'
  | 'Request Reassigned'
  | string;

export interface EmailPreviewRecord {
  id: string;
  requestId: number;
  requestNo: string;
  requestTitle: string;
  emailType: EmailPreviewType;
  subject: string;
  fromEmail: string;
  toEmail: string;
  recipientName: string;
  requesterName: string;
  requesterEmail: string;
  approverName: string;
  approverEmail: string;
  actionBy?: string;
  category: string;
  status: string;
  deadline: string;
  sentAt: string;
  timeAgo?: string;
  eventMessage: string;
  reason: string;
  targetPath: string;
  sortTimestamp: number;
}

interface RawRequestSummary {
  requestId: number;
  requestNo: string;
  title: string;
  category: string;
  requesterName: string;
  requesterEmail: string;
  approverName: string;
  approverEmail: string;
  status: string;
  submissionDate: string;
  deadline: string;
}

const EMAIL_FILTER_OPTIONS: Array<{ key: string; label: string }> = [
  { key: 'ALL', label: 'All' },
  { key: 'Approve Request', label: 'Approve Request' },
  { key: 'Request Approved', label: 'Approved' },
  { key: 'Request Rejected', label: 'Rejected' },
  { key: 'Clarification Required', label: 'Clarification' },
  { key: 'Request Reassigned', label: 'Reassigned' },
];

const getRecordValue = (
  record: Record<string, unknown>,
  ...keys: string[]
): unknown => {
  const wanted = new Set(keys.map((k) => k.toLowerCase()));
  for (const [key, value] of Object.entries(record)) {
    if (wanted.has(key.toLowerCase()) && value !== undefined && value !== null) {
      return value;
    }
  }
  return undefined;
};

const extractApiRecords = (data: unknown): Record<string, unknown>[] => {
  let value: unknown = data;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof value === 'string') {
      const trimmed = value.trim();
      if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return [];
      try {
        value = JSON.parse(trimmed);
        continue;
      } catch {
        return [];
      }
    }
    if (Array.isArray(value)) {
      return value.filter(
        (item): item is Record<string, unknown> =>
          typeof item === 'object' && item !== null && !Array.isArray(item)
      );
    }
    if (!value || typeof value !== 'object') return [];

    const record = value as Record<string, unknown>;
    const wrapperKey = Object.keys(record).find((key) =>
      ['notificationlog', 'data', 'result', 'items'].includes(key.toLowerCase())
    );
    if (wrapperKey) {
      value = record[wrapperKey];
      continue;
    }
    return [record];
  }
  return [];
};

const parseTimestamp = (rawDate?: string): number => {
  if (!rawDate) return 0;
  const trimmed = rawDate.trim();
  if (!trimmed) return 0;

  // Handle DD-MM-YYYY or DD-MM-YYYY HH:mm AM/PM format returned by backend
  const ddmmyyyy = trimmed.match(
    /^(\d{2})[-/](\d{2})[-/](\d{4})(?:\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?$/i
  );
  if (ddmmyyyy) {
    const day = Number(ddmmyyyy[1]);
    const month = Number(ddmmyyyy[2]) - 1;
    const year = Number(ddmmyyyy[3]);
    let hours = ddmmyyyy[4] ? Number(ddmmyyyy[4]) : 0;
    const mins = ddmmyyyy[5] ? Number(ddmmyyyy[5]) : 0;
    const meridiem = ddmmyyyy[6]?.toUpperCase();
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    const ts = new Date(year, month, day, hours, mins).getTime();
    return Number.isNaN(ts) ? 0 : ts;
  }

  const parsed = Date.parse(trimmed);
  return Number.isNaN(parsed) ? 0 : parsed;
};

const escapeHtml = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const classifyEmailType = (
  title: string,
  content: string,
  requestStatus: string
): EmailPreviewType => {
  const combined = `${title} ${content} ${requestStatus}`.toLowerCase();
  const titleLower = title.toLowerCase();

  if (titleLower.includes('approved') || (titleLower === '' && requestStatus.toLowerCase() === 'approved')) {
    return 'Request Approved';
  }
  if (titleLower.includes('rejected') || titleLower.includes('reject')) {
    return 'Request Rejected';
  }
  if (titleLower.includes('clarif')) {
    return 'Clarification Required';
  }
  if (
    titleLower.includes('reassign') ||
    titleLower.includes('delegat') ||
    titleLower.includes('referral')
  ) {
    return 'Request Reassigned';
  }
  if (
    titleLower.includes('approval required') ||
    titleLower.includes('submitted') ||
    titleLower.includes('resubmitted') ||
    titleLower.includes('reminder') ||
    titleLower.includes('pending')
  ) {
    return 'Approve Request';
  }

  if (combined.includes('approved')) return 'Request Approved';
  if (combined.includes('reject')) return 'Request Rejected';
  if (combined.includes('clarif')) return 'Clarification Required';
  if (combined.includes('reassign') || combined.includes('delegat')) return 'Request Reassigned';
  if (
    combined.includes('pending') ||
    combined.includes('review') ||
    combined.includes('approval')
  ) {
    return 'Approve Request';
  }

  return title.trim() || requestStatus.trim() || 'Request Notification';
};

const getEmailTypeBadgeClass = (emailType: string): string => {
  const lower = emailType.toLowerCase();
  if (lower.includes('approved')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  if (lower.includes('reject')) {
    return 'bg-rose-50 text-rose-700 border-rose-200';
  }
  if (lower.includes('clarif')) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  if (lower.includes('reassign')) {
    return 'bg-indigo-50 text-indigo-700 border-indigo-200';
  }
  return 'bg-sky-50 text-sky-700 border-sky-200';
};

const buildSummaryEmailItem = (params: {
  id: string;
  requestId: number;
  notifTitle: string;
  notifContent: string;
  createdAt: string;
  timeAgo: string;
  reqSummary?: RawRequestSummary;
}): EmailPreviewRecord => {
  const { id, requestId, notifTitle, notifContent, createdAt, timeAgo, reqSummary } = params;
  const requestNo =
    reqSummary?.requestNo || (requestId > 0 ? `REQ-${requestId}` : 'Request');
  const requestTitle = reqSummary?.title || '';
  const requesterName = reqSummary?.requesterName || '';
  const requesterEmail = reqSummary?.requesterEmail || '';
  const approverName = reqSummary?.approverName || '';
  const approverEmail = reqSummary?.approverEmail || '';
  const reqStatus = reqSummary?.status || '';
  const category = reqSummary?.category || '';
  const deadline = reqSummary?.deadline || '';

  const emailType = classifyEmailType(notifTitle, notifContent, reqStatus);

  const isRequesterRecipient =
    emailType === 'Request Approved' ||
    emailType === 'Request Rejected' ||
    emailType === 'Clarification Required';

  const toEmail = isRequesterRecipient
    ? requesterEmail || approverEmail
    : approverEmail || requesterEmail;
  const recipientName = isRequesterRecipient
    ? requesterName || approverName
    : approverName || requesterName;

  const subject = requestNo && requestNo !== 'Request'
    ? `${emailType} – ${requestNo}`
    : emailType;

  let status = reqStatus || emailType;
  let defaultMessage = notifContent;
  let defaultReason = notifContent;

  if (emailType === 'Request Approved') {
    status = 'Approved';
    if (!defaultMessage) {
      defaultMessage = `Your request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been approved${approverName ? ` by ${approverName}` : ''}.`;
    }
    defaultReason = NOTIFICATION_REASONS.APPROVED;
  } else if (emailType === 'Request Rejected') {
    status = 'Rejected';
    if (!defaultMessage) {
      defaultMessage = `Your request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been rejected${approverName ? ` by ${approverName}` : ''}.`;
    }
    defaultReason = notifContent || NOTIFICATION_REASONS.REJECTED;
  } else if (emailType === 'Clarification Required') {
    status = 'Clarification Required';
    if (!defaultMessage) {
      defaultMessage = `Additional clarification is required for request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''}.`;
    }
    defaultReason = notifContent || NOTIFICATION_REASONS.CLARIFICATION_REQUIRED;
  } else if (emailType === 'Request Reassigned') {
    status = reqStatus || 'Reassigned';
    if (!defaultMessage) {
      defaultMessage = `Request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been reassigned to you for review and sign-off.`;
    }
    defaultReason = notifContent || NOTIFICATION_REASONS.REASSIGNED;
  } else if (emailType === 'Approve Request') {
    status = reqStatus || 'Pending Approval';
    if (!defaultMessage) {
      defaultMessage = `Request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been submitted${requesterName ? ` by ${requesterName}` : ''} and requires your approval.`;
    }
    defaultReason = notifContent || NOTIFICATION_REASONS.NEW_APPROVAL_REQUIRED;
  }

  const targetPath =
    isRequesterRecipient && requestId > 0
      ? `/my-request/${requestId}`
      : requestId > 0
        ? `/approvals/${requestId}`
        : '/dashboard';

  const sentAt = createdAt || reqSummary?.submissionDate || '';
  const sortTimestamp = parseTimestamp(sentAt);

  return {
    id,
    requestId,
    requestNo,
    requestTitle,
    emailType,
    subject,
    fromEmail: 'no-reply@srmtech.com',
    toEmail,
    recipientName,
    requesterName,
    requesterEmail,
    approverName,
    approverEmail,
    actionBy: approverName,
    category,
    status,
    deadline,
    sentAt,
    timeAgo,
    eventMessage: defaultMessage || 'Workflow notification generated by EasyApprove.',
    reason: defaultReason || 'Workflow status update.',
    targetPath,
    sortTimestamp,
  };
};

export interface HeaderEmailPreviewProps {
  userId: number | null;
  isOpen: boolean;
  selectedEmail: EmailPreviewRecord | null;
  onSelectEmail: (email: EmailPreviewRecord | null) => void;
  refreshKey: number;
  onLoadedCountChange?: (count: number) => void;
}

export const HeaderEmailPreview: React.FC<HeaderEmailPreviewProps> = ({
  userId,
  isOpen,
  selectedEmail,
  onSelectEmail,
  refreshKey,
  onLoadedCountChange,
}) => {
  const [emails, setEmails] = useState<EmailPreviewRecord[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [iframeHeight, setIframeHeight] = useState<number>(620);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const loadEmails = useCallback(async () => {
    const numericUserId = Number(userId || 0);
    if (!Number.isInteger(numericUserId) || numericUserId <= 0) {
      setEmails([]);
      onLoadedCountChange?.(0);
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      const [notifRes, myReqRes, approvalRes] = await Promise.allSettled([
        fetchNotificationLog(numericUserId, {
          IsUnRead: true,
          pageNo: 1,
          recordCount: 100,
        }),
        fetchMyRequests(numericUserId, {
          pageNo: 1,
          recordCount: 100,
        }),
        fetchApprovalUsers(numericUserId, {
          pageNo: 1,
          recordCount: 100,
        }),
      ]);

      const allFailed =
        notifRes.status === 'rejected' &&
        myReqRes.status === 'rejected' &&
        approvalRes.status === 'rejected';
      if (allFailed) {
        throw new Error('Unable to load application workflow and email preview data.');
      }

      const requestMap = new Map<number, RawRequestSummary>();
      const ingestRequests = (rawData: unknown) => {
        extractApiRecords(rawData).forEach((rec) => {
          const reqId = Number(getRecordValue(rec, 'RequestID') ?? 0);
          if (!Number.isInteger(reqId) || reqId <= 0) return;

          const existing = requestMap.get(reqId);
          const next: RawRequestSummary = {
            requestId: reqId,
            requestNo: String(
              getRecordValue(rec, 'RequestNo', 'RequestNumber') ?? existing?.requestNo ?? ''
            ).trim(),
            title: String(getRecordValue(rec, 'Title') ?? existing?.title ?? '').trim(),
            category: String(
              getRecordValue(rec, 'RequestCategory', 'Category') ?? existing?.category ?? ''
            ).trim(),
            requesterName: String(
              getRecordValue(rec, 'RequesterName', 'Requester', 'RequestedByName') ??
                existing?.requesterName ??
                ''
            ).trim(),
            requesterEmail: String(
              getRecordValue(rec, 'RequesterEmail', 'RequestedByEmail') ??
                existing?.requesterEmail ??
                ''
            ).trim(),
            approverName: String(
              getRecordValue(rec, 'AssignedTo', 'AssignedToName', 'ApproverName') ??
                existing?.approverName ??
                ''
            ).trim(),
            approverEmail: String(
              getRecordValue(rec, 'AssignedToEmail', 'ApproverEmail') ??
                existing?.approverEmail ??
                ''
            ).trim(),
            status: String(
              getRecordValue(rec, 'RequestStatus', 'Status') ?? existing?.status ?? ''
            ).trim(),
            submissionDate: String(
              getRecordValue(rec, 'SubmissionDate', 'CreatedAt') ??
                existing?.submissionDate ??
                ''
            ).trim(),
            deadline: String(
              getRecordValue(rec, 'DeadlineDate', 'Deadline') ?? existing?.deadline ?? ''
            ).trim(),
          };
          requestMap.set(reqId, next);
        });
      };

      if (myReqRes.status === 'fulfilled') ingestRequests(myReqRes.value);
      if (approvalRes.status === 'fulfilled') ingestRequests(approvalRes.value);

      const items: EmailPreviewRecord[] = [];
      const seenNotifIds = new Set<number>();
      const coveredRequestIds = new Set<number>();

      if (notifRes.status === 'fulfilled') {
        extractApiRecords(notifRes.value).forEach((notif, idx) => {
          const notifId = Number(getRecordValue(notif, 'NotificationID') ?? 0);
          if (notifId > 0) {
            if (seenNotifIds.has(notifId)) return;
            seenNotifIds.add(notifId);
          }

          const reqId = Number(getRecordValue(notif, 'RequestID') ?? 0);
          if (reqId > 0) coveredRequestIds.add(reqId);

          const reqSummary = reqId > 0 ? requestMap.get(reqId) : undefined;
          const notifTitle = String(getRecordValue(notif, 'Title') ?? '').trim();
          const notifContent = String(
            getRecordValue(notif, 'NotificationContent') ?? ''
          ).trim();
          const createdAt = String(getRecordValue(notif, 'CreatedAt') ?? '').trim();
          const timeAgo = String(getRecordValue(notif, 'TimeAgo') ?? '').trim();

          items.push(
            buildSummaryEmailItem({
              id: notifId > 0 ? `notif-${notifId}` : `notif-idx-${idx}`,
              requestId: reqId,
              notifTitle,
              notifContent,
              createdAt,
              timeAgo,
              reqSummary,
            })
          );
        });
      }

      // Include workflow email previews derived from remaining live requests not in notifications
      requestMap.forEach((reqSummary, reqId) => {
        if (coveredRequestIds.has(reqId)) return;
        items.push(
          buildSummaryEmailItem({
            id: `req-${reqId}`,
            requestId: reqId,
            notifTitle: reqSummary.status,
            notifContent: '',
            createdAt: reqSummary.submissionDate,
            timeAgo: '',
            reqSummary,
          })
        );
      });

      items.sort((a, b) => {
        if (b.sortTimestamp !== a.sortTimestamp) {
          return b.sortTimestamp - a.sortTimestamp;
        }
        return b.requestId - a.requestId;
      });

      setEmails(items);
      onLoadedCountChange?.(items.length);
    } catch (err) {
      console.error('Failed to load email preview list:', err);
      setError('Unable to load email previews.');
    } finally {
      setIsLoading(false);
    }
  }, [userId, onLoadedCountChange]);

  useEffect(() => {
    if (isOpen) {
      void loadEmails();
    }
  }, [isOpen, refreshKey, loadEmails]);

  const handleOpenPreview = async (item: EmailPreviewRecord) => {
    onSelectEmail(item);
    setIframeHeight(620);

    const numericUserId = Number(userId || 0);
    if (
      !Number.isInteger(numericUserId) ||
      numericUserId <= 0 ||
      !Number.isInteger(item.requestId) ||
      item.requestId <= 0
    ) {
      return;
    }

    setIsLoadingDetail(true);
    try {
      const response = await fetchRequests(numericUserId, item.requestId);
      const unwrapped = extractApiRecords(response)[0];
      if (!unwrapped) return;

      const nestedReq = getRecordValue(unwrapped, 'Request');
      const reqRec =
        nestedReq && typeof nestedReq === 'object' && !Array.isArray(nestedReq)
          ? (nestedReq as Record<string, unknown>)
          : unwrapped;

      const getVal = (...keys: string[]) =>
        getRecordValue(reqRec, ...keys) ?? getRecordValue(unwrapped, ...keys);

      const requestNo = String(
        getVal('RequestNo', 'RequestNumber') ?? item.requestNo
      ).trim();
      const requestTitle = String(getVal('Title') ?? item.requestTitle).trim();
      const requesterName = String(
        getVal('RequesterName', 'Requester', 'RequestedByName') ??
          item.requesterName
      ).trim();
      const requesterEmail = String(
        getVal('RequesterEmail', 'RequestedByEmail') ?? item.requesterEmail
      ).trim();
      const approverName = String(
        getVal('AssignedTo', 'AssignedToName', 'ApproverName') ??
          item.approverName
      ).trim();
      const approverEmail = String(
        getVal('AssignedToEmail', 'ApproverEmail') ?? item.approverEmail
      ).trim();
      const reqStatus = String(
        getVal('RequestStatus', 'Status') ?? item.status
      ).trim();
      const statusBy = String(
        getVal('StatusBy', 'ApprovedBy', 'RejectedBy') ?? ''
      ).trim();
      const statusReason = String(
        getVal('StatusReason', 'ApprovalRemarks', 'RejectionRemarks', 'Reason') ??
          ''
      ).trim();
      const deadline = String(
        getVal('DeadlineDate', 'Deadline') ?? item.deadline
      ).trim();
      const category = String(
        getVal('RequestCategory', 'Category') ?? item.category
      ).trim();
      const statusAt = String(
        getVal('StatusAt', 'UpdatedAt', 'SubmissionDate') ?? item.sentAt
      ).trim();

      const clarifications = extractApiRecords(
        getRecordValue(unwrapped, 'ClarificationComments')
      );
      const latestClarif = clarifications[clarifications.length - 1];
      const clarifyBy = latestClarif
        ? String(getRecordValue(latestClarif, 'ClarifyCommentedBy') ?? '').trim()
        : '';
      const clarifyText = latestClarif
        ? String(getRecordValue(latestClarif, 'ClarificationDetails') ?? '').trim()
        : '';

      const reassignments = extractApiRecords(
        getRecordValue(unwrapped, 'RessignmentDetails', 'ReassignmentDetails')
      );
      const latestReassign = reassignments[reassignments.length - 1];
      const reassignedToName = latestReassign
        ? String(getRecordValue(latestReassign, 'AssignedTo') ?? '').trim()
        : '';
      const reassignedToEmail = latestReassign
        ? String(getRecordValue(latestReassign, 'AssignedToEmail') ?? '').trim()
        : '';
      const reassignedFromName = latestReassign
        ? String(getRecordValue(latestReassign, 'AssignedBy') ?? '').trim()
        : '';
      const reassignedReason = latestReassign
        ? String(
            getRecordValue(latestReassign, 'ReassignedReason', 'StatusReason') ?? ''
          ).trim()
        : '';

      const typeLower = item.emailType.toLowerCase();
      let toEmail = item.toEmail;
      let recipientName = item.recipientName;
      let actionBy = statusBy || approverName;
      let eventMessage = item.eventMessage;
      let reason = item.reason;
      let finalStatus = item.status;

      if (typeLower.includes('approved')) {
        toEmail = requesterEmail || item.toEmail;
        recipientName = requesterName || item.recipientName;
        finalStatus = 'Approved';
        eventMessage = `Your request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been approved${actionBy ? ` by ${actionBy}` : ''}.`;
        reason = statusReason || item.reason || NOTIFICATION_REASONS.APPROVED;
      } else if (typeLower.includes('reject')) {
        toEmail = requesterEmail || item.toEmail;
        recipientName = requesterName || item.recipientName;
        finalStatus = 'Rejected';
        eventMessage = `Your request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been rejected${actionBy ? ` by ${actionBy}` : ''}.`;
        reason = statusReason || item.reason || NOTIFICATION_REASONS.REJECTED;
      } else if (typeLower.includes('clarif')) {
        toEmail = requesterEmail || item.toEmail;
        recipientName = requesterName || item.recipientName;
        actionBy = clarifyBy || statusBy || approverName;
        finalStatus = 'Clarification Required';
        eventMessage = `Additional clarification is required for your request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''}${actionBy ? ` (requested by ${actionBy})` : ''}.`;
        reason =
          clarifyText ||
          statusReason ||
          item.reason ||
          NOTIFICATION_REASONS.CLARIFICATION_REQUIRED;
      } else if (typeLower.includes('reassign')) {
        toEmail = reassignedToEmail || approverEmail || item.toEmail;
        recipientName = reassignedToName || approverName || item.recipientName;
        actionBy = reassignedToName || approverName;
        finalStatus = reqStatus || 'Reassigned';
        eventMessage = `Request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been reassigned to you for review and sign-off${reassignedFromName ? ` by ${reassignedFromName}` : ''}.`;
        reason =
          reassignedReason ||
          statusReason ||
          item.reason ||
          NOTIFICATION_REASONS.REASSIGNED;
      } else if (typeLower.includes('approve request')) {
        toEmail = approverEmail || item.toEmail;
        recipientName = approverName || item.recipientName;
        actionBy = approverName;
        finalStatus = reqStatus || 'Pending Approval';
        eventMessage = `Request ${requestNo}${requestTitle ? ` – ${requestTitle}` : ''} has been submitted${requesterName ? ` by ${requesterName}` : ''} and requires your approval.`;
        reason = statusReason || item.reason || NOTIFICATION_REASONS.NEW_APPROVAL_REQUIRED;
      }

      const enriched: EmailPreviewRecord = {
        ...item,
        requestNo,
        requestTitle,
        subject: `${item.emailType} – ${requestNo}`,
        toEmail,
        recipientName,
        requesterName,
        requesterEmail,
        approverName: actionBy || approverName,
        approverEmail,
        actionBy,
        category,
        status: finalStatus,
        deadline,
        sentAt: item.sentAt || statusAt,
        eventMessage,
        reason,
      };

      onSelectEmail(enriched);
      setEmails((prev) => prev.map((e) => (e.id === item.id ? enriched : e)));
    } catch (err) {
      console.error('Failed to load request details for email preview:', err);
    } finally {
      setIsLoadingDetail(false);
    }
  };

  const filteredEmails = useMemo(() => {
    if (activeFilter === 'ALL') return emails;
    return emails.filter(
      (e) => e.emailType.toLowerCase() === activeFilter.toLowerCase()
    );
  }, [emails, activeFilter]);

  const renderedEmailHtml = useMemo(() => {
    if (!selectedEmail) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const requestUrl = `${origin}${selectedEmail.targetPath}`;

    return renderRequestNotificationEmail({
      heading: escapeHtml(selectedEmail.emailType),
      subject: escapeHtml(selectedEmail.subject),
      recipientName: escapeHtml(selectedEmail.recipientName || 'User'),
      recipientEmail: escapeHtml(selectedEmail.toEmail || '—'),
      requestId: escapeHtml(selectedEmail.requestNo || String(selectedEmail.requestId)),
      requestTitle: escapeHtml(selectedEmail.requestTitle || 'Approval Request'),
      requesterName: escapeHtml(selectedEmail.requesterName || '—'),
      approverName: escapeHtml(
        selectedEmail.actionBy || selectedEmail.approverName || 'Approver'
      ),
      category: escapeHtml(selectedEmail.category || 'Approval Request'),
      status: escapeHtml(selectedEmail.status || 'Pending'),
      deadline: escapeHtml(selectedEmail.deadline || 'Standard SLA'),
      eventMessage: escapeHtml(selectedEmail.eventMessage),
      reason: escapeHtml(selectedEmail.reason),
      requestUrl,
      supportEmail: 'support@srmtech.com',
    });
  }, [selectedEmail]);

  const handleIframeLoad = () => {
    try {
      const doc = iframeRef.current?.contentDocument;
      const bodyHeight = doc?.body?.scrollHeight ?? doc?.documentElement?.scrollHeight ?? 0;
      if (bodyHeight > 0) {
        setIframeHeight(Math.max(bodyHeight + 16, 480));
      }
    } catch {
      // ignore cross-frame measurement issues
    }
  };

  if (selectedEmail) {
    return (
      <div className="-mx-6 -my-6 flex flex-col bg-slate-50/70 min-h-full">
        {/* Top Action & Read-only Indicator Bar */}
        <div className="px-5 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-2 sticky top-0 z-10">
          <button
            type="button"
            onClick={() => onSelectEmail(null)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-emerald-700 transition-colors cursor-pointer"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Emails</span>
          </button>

          <div className="flex items-center gap-2">
            {isLoadingDetail && (
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                <Loader2 className="h-3 w-3 animate-spin text-emerald-600" />
                Updating details...
              </span>
            )}
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
              <ShieldCheck className="h-3 w-3" />
              Read-only Preview
            </span>
          </div>
        </div>

        {/* Inbox Envelope Metadata */}
        <div className="p-4 sm:p-5 bg-white border-b border-slate-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center flex-wrap gap-2 mb-1.5">
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getEmailTypeBadgeClass(
                    selectedEmail.emailType
                  )}`}
                >
                  {selectedEmail.emailType}
                </span>
                {selectedEmail.requestNo && (
                  <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                    {selectedEmail.requestNo}
                  </span>
                )}
              </div>
              <h4 className="text-sm sm:text-base font-bold text-slate-900 leading-snug break-words">
                {selectedEmail.subject}
              </h4>
            </div>

            <img
              src={layoutLogo}
              alt="SRM Group"
              className="h-7 w-auto object-contain shrink-0 hidden sm:block"
            />
          </div>

          <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-slate-100 text-xs">
            <div className="flex items-baseline gap-2">
              <span className="text-slate-400 font-medium w-12 shrink-0">From:</span>
              <span className="text-slate-800 font-medium truncate">
                EasyApprove &lt;{selectedEmail.fromEmail}&gt;
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-slate-400 font-medium w-12 shrink-0">To:</span>
              <span className="text-slate-800 font-medium break-all">
                {selectedEmail.recipientName
                  ? `${selectedEmail.recipientName}${selectedEmail.toEmail ? ` <${selectedEmail.toEmail}>` : ''}`
                  : selectedEmail.toEmail || '—'}
              </span>
            </div>
            {(selectedEmail.sentAt || selectedEmail.timeAgo) && (
              <div className="flex items-baseline gap-2">
                <span className="text-slate-400 font-medium w-12 shrink-0">Sent:</span>
                <span className="text-slate-600">
                  {selectedEmail.sentAt || selectedEmail.timeAgo}
                  {selectedEmail.sentAt && selectedEmail.timeAgo
                    ? ` (${selectedEmail.timeAgo})`
                    : ''}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Rendered Application HTML Email Template Preview */}
        <div className="p-3 sm:p-4 flex-1">
          <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <iframe
              ref={iframeRef}
              title="Email Content Preview"
              srcDoc={renderedEmailHtml}
              onLoad={handleIframeLoad}
              style={{ height: `${iframeHeight}px` }}
              className="w-full border-0 bg-[#f8fafc] block"
              sandbox="allow-same-origin"
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="-mx-6 -my-6 flex flex-col">
      {/* Filter Chips & Info Bar */}
      <div className="px-4 py-3 bg-slate-50/80 border-b border-slate-200 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] text-slate-500">
            Preview workflow emails generated from live request and notification data.
          </p>
          <button
            type="button"
            onClick={() => void loadEmails()}
            disabled={isLoading}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 cursor-pointer disabled:opacity-50 shrink-0"
            title="Refresh email previews"
          >
            <RefreshCw className={`h-3 w-3 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {emails.length > 0 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {EMAIL_FILTER_OPTIONS.map((opt) => {
              const active = activeFilter === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setActiveFilter(opt.key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Email Records List */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center py-16 text-slate-500">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600 mb-2" />
          <span className="text-xs">Loading email previews...</span>
        </div>
      ) : error ? (
        <div className="py-12 px-6 text-center">
          <p className="text-xs text-rose-600 mb-3">{error}</p>
          <button
            type="button"
            onClick={() => void loadEmails()}
            className="px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 rounded-md hover:bg-emerald-700 transition cursor-pointer"
          >
            Retry
          </button>
        </div>
      ) : filteredEmails.length === 0 ? (
        <div className="py-16 px-6 text-center text-slate-400">
          <Mail className="h-8 w-8 mx-auto mb-2 opacity-40 text-slate-400" />
          <p className="text-xs font-medium text-slate-500">
            {emails.length === 0
              ? 'No email preview records available'
              : `No "${activeFilter}" emails found`}
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {filteredEmails.map((item) => {
            const dateDisplay = item.sentAt || item.timeAgo;
            return (
              <div
                key={item.id}
                onClick={() => void handleOpenPreview(item)}
                className="p-4 bg-white hover:bg-emerald-50/40 transition-colors cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getEmailTypeBadgeClass(
                      item.emailType
                    )}`}
                  >
                    {item.emailType}
                  </span>
                  {dateDisplay && (
                    <span className="text-[10px] text-slate-400 inline-flex items-center gap-1 shrink-0">
                      <Calendar className="h-3 w-3" />
                      {dateDisplay}
                    </span>
                  )}
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-900 line-clamp-1">
                    {item.subject}
                  </p>
                  {item.requestTitle && (
                    <p className="text-[11px] text-slate-600 line-clamp-1 mt-0.5">
                      {item.requestTitle}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] font-mono text-slate-500 truncate">
                    To: {item.toEmail || '—'}
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleOpenPreview(item);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 transition-colors cursor-pointer shrink-0"
                  >
                    <Eye className="h-3 w-3" />
                    <span>Preview</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default HeaderEmailPreview;

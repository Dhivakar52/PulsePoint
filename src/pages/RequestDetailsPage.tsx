import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useParams, useNavigate, useLocation } from "react-router-dom";
import { nominationService } from "../services/nominationService";
import {
  fetchGroups,
  fetchRequests,
  fetchUsersCC,
  fetchRequestLog,
  getModificationCountFromVersionNo,
  fetchRequestVersions,
  type RequestVersionItem,
  fetchRequestComments,
  saveRequestComment,
  updateRequestComment,
  isApiMutationFailure,
  parseApiResponse,
  parseParticipantRoleId,
  saveRequestActions,
  downloadUploadedFile,
  type SaveRequestActionsPayload,
  type RequestActionAttachmentPayload,
  type SaveRequestCommentsPayload,
} from "@/services/servicesApi";
import {
  REQUEST_ACTION_TYPES,
  REQUEST_PARTICIPANT_ROLE_IDS,
} from "@/constants/requestActionConstants";
import type { Nomination, RequestComment, SupportingDocument, TimelineEvent, ReassignmentItem, DecisionRecord } from "../dataTypes/nomination";
import { ActionAttachmentSection } from "@/components/shared/ActionAttachmentSection";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "sonner";
import { formatDateDDMMYYYY, formatToISO, parseDate } from "@/lib/utils";
import { StatusBadge } from "@/components/shared/StatusBadge";
import { getStatusConfig } from "@/config/status.config";
import { useAuthStore } from "@/store/useAuthStore";
import { Eye, ChevronLeft, ChevronRight, ChevronDown, ChevronUp } from "lucide-react";
import FilePreviewModal from "@/components/SelfNomination/FilePreviewModal";

// Format currency in INR
function fmtINR(val: unknown): string {
  const num = Number(val) || 0;
  return "₹ " + num.toLocaleString("en-IN");
}

export const parseVersionNumber = (v?: string | number | null): number => {
  if (typeof v === "number") return v;
  if (!v) return 1;
  const match = String(v).match(/(\d+)/);
  return match ? parseInt(match[1], 10) : 1;
};

function isRequestActionSuccess(response: unknown): boolean {
  const inspectValue = (value: unknown, depth = 0): boolean => {
    if (depth > 5) return true;
    // Empty 2xx response bodies indicate the HTTP action succeeded without a payload
    if (value === undefined || value === null) return true;
    if (typeof value === "boolean") return value;
    if (typeof value === "number") return Number.isFinite(value) && value > 0;
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return true;
      if (/^-?\d+$/.test(trimmed)) return Number(trimmed) > 0;
      const lower = trimmed.toLowerCase();
      if (lower === "true") return true;
      if (lower === "false") return false;
      if (trimmed.startsWith("{") || trimmed.startsWith("[")) {
        try {
          return inspectValue(JSON.parse(trimmed) as unknown, depth + 1);
        } catch {
          return true;
        }
      }
      return true;
    }
    if (Array.isArray(value)) {
      if (value.length === 0) return true;
      return inspectValue(value[0], depth + 1);
    }
    if (typeof value === "object") {
      const record = value as Record<string, unknown>;

      for (const flagKey of ["success", "Success", "isSuccess", "IsSuccess", "ok"]) {
        if (record[flagKey] === false) return false;
      }

      if (
        (typeof record.error === "string" && record.error.trim() !== "") ||
        (typeof record.Error === "string" && record.Error.trim() !== "")
      ) {
        return false;
      }

      const statusCode = record.statusCode ?? record.StatusCode;
      if (typeof statusCode === "number" && statusCode >= 400) {
        return false;
      }

      const resultKey = Object.keys(record).find((key) =>
        ["result", "data"].includes(key.toLowerCase())
      );
      if (resultKey && record[resultKey] !== undefined && record[resultKey] !== null) {
        return inspectValue(record[resultKey], depth + 1);
      }

      return true;
    }
    return true;
  };

  return inspectValue(response);
}

// Format date helper
function fmtDate(val: unknown): string {
  if (!val) return "—";
  const formatted = formatDateDDMMYYYY(val as string | number | Date);
  return formatted || String(val);
}

// Format date-time helper
function fmtDateTime(val: unknown): string {
  if (!val) return "—";
  if (typeof val === "string" && /^\d{1,2}-\d{1,2}-\d{4}\s+\d{1,2}:\d{2}\s+[AP]M$/i.test(val.trim())) {
    return val.trim();
  }
  try {
    const d = parseDate(val as string | number | Date);
    if (!d) return String(val);
    return (
      formatDateDDMMYYYY(d) +
      " " +
      d.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
      })
    );
  } catch {
    return String(val);
  }
}

// Initials generator
function getInitials(name?: string): string {
  if (!name) return "U";
  return name
    .split(" ")
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

// Min deadline 3 business days ahead
function minDeadlineISO(): string {
  const d = new Date();
  d.setDate(d.getDate() + 3);
  return d.toISOString().split("T")[0];
}

interface RequestDetailsPageProps {
  mode?: "my-requests" | "approvals";
}

type RequestApiRecord = Record<string, unknown>;

const getCommentRecords = (data: unknown): RequestApiRecord[] => {
  let value = data;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof value === "string") {
      try {
        value = JSON.parse(value) as unknown;
        continue;
      } catch {
        return [];
      }
    }
    if (Array.isArray(value)) {
      return value.filter(
        (item): item is RequestApiRecord =>
          typeof item === "object" && item !== null && !Array.isArray(item)
      );
    }
    if (!value || typeof value !== "object") return [];

    const record = value as RequestApiRecord;
    const wrapperKey = Object.keys(record).find((key) =>
      ["data", "result", "requestcomments", "comments", "items"].includes(key.toLowerCase())
    );
    if (wrapperKey) {
      value = record[wrapperKey];
      continue;
    }
    return [record];
  }
  return [];
};

const mapRequestComments = (data: unknown, requestId: number): RequestComment[] =>
  getCommentRecords(data).map((record, index) => {
    const getValue = (...keys: string[]) => getApiValue(record, ...keys);
    const commentId = getValue("RequestCommentID", "CommentID", "ID", "Id");
    const parentId = getValue("ParentCommentID", "ParentID");
    const userId = getValue("CommentedBy", "CommentedByID", "UserID", "CreatedBy");
    const createdAt = getValue("CreatedAt", "CreatedDate", "CommentedAt", "CommentDate");
    const updatedAt = getValue("UpdatedAt", "UpdatedDate", "ModifiedDate");
    const version = Number(getValue("Version", "VersionNo"));
    const participantRoleId = parseParticipantRoleId(
      getValue("RequestParticipantRoleID", "ParticipantRoleID", "CommenterRoleID")
    );
    const rawParticipantRole = getValue(
      "RequestParticipantRole",
      "ParticipantRole",
      "ParticipantRoleName"
    );
    const participantRole =
      typeof rawParticipantRole === "string" && rawParticipantRole.trim() !== ""
        ? rawParticipantRole.trim()
        : undefined;
    const authorRole = String(getValue("RoleName", "AuthorRole", "UserRole") ?? "").trim();
    const rawIsCc = getValue("IsCC", "IsCc", "IsCcUser", "IsCCUser");
    const normalizedCombinedRole = (participantRole || authorRole).toLowerCase();
    const isCcFromComment =
      rawIsCc === true ||
      rawIsCc === 1 ||
      String(rawIsCc ?? "").toLowerCase() === "true" ||
      participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.CC_USER ||
      /\bcc\b|cc[\s_-]*user/i.test(normalizedCombinedRole);

    return {
      id: String(commentId ?? `comment-${index}`),
      requestId: String(getValue("RequestID") ?? requestId),
      authorName: String(getValue("CommentedByName", "UserName", "AuthorName", "CreatedByName") ?? (userId ? ` ${userId}` : "User")),
      authorEmail: String(getValue("CommentedByEmail", "Email", "AuthorEmail") ?? ""),
      authorRole,
      participantRoleId,
      participantRole,
      isCcUser: isCcFromComment || undefined,
      commentedBy: Number(userId) || undefined,
      createdBy: Number(getValue("CreatedBy")) || undefined,
      text: String(getValue("CommentsText", "CommentText", "Text") ?? ""),
      createdAt: (createdAt as string | number | undefined) ?? new Date().toISOString(),
      updatedAt: updatedAt as string | number | undefined,
      parentId: parentId === undefined || parentId === null || Number(parentId) === 0
        ? null
        : String(parentId),
      version: version > 0 ? version : undefined,
    };
  }).filter((comment) => comment.text.trim() !== "");

const isCurrentUserComment = (
  comment: RequestComment,
  currentUserEmail: string,
  currentUserId: number
): boolean => {
  const commentEmail = (comment.authorEmail || "").trim().toLowerCase();
  if (currentUserEmail && commentEmail && commentEmail === currentUserEmail) {
    return true;
  }
  if (
    Number.isInteger(currentUserId) &&
    currentUserId > 0 &&
    ((comment.commentedBy !== undefined && comment.commentedBy === currentUserId) ||
      (comment.createdBy !== undefined && comment.createdBy === currentUserId))
  ) {
    return true;
  }
  return false;
};

interface ApprovalCommentRoleContext {
  isOwnComment: boolean;
  isCurrentUserCcRole: boolean;
  ccEmailSet: Set<string>;
  ccUserIdSet: Set<number>;
  requesterEmail: string;
  approverEmail: string;
  secondaryApproverEmail: string;
  assignedToId?: number;
}

const getApprovalCommentRoleMeta = (
  comment: RequestComment,
  context: ApprovalCommentRoleContext
): { isCcComment: boolean; badgeLabel: string | null; badgeClassName: string } => {
  const rawRoleText = (comment.participantRole || comment.authorRole || "").trim();
  const normalizedRole = rawRoleText.toLowerCase();

  const isExplicitNonCcRole =
    comment.participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.REQUESTER ||
    comment.participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.APPROVER ||
    normalizedRole === "admin" ||
    normalizedRole.includes("approver") ||
    normalizedRole.includes("requester");

  const commentEmail = (comment.authorEmail || "").trim().toLowerCase();
  const commentUserId = comment.commentedBy ?? comment.createdBy;
  const isKnownRequesterOrApprover =
    (commentEmail !== "" &&
      (commentEmail === context.requesterEmail ||
        commentEmail === context.approverEmail ||
        commentEmail === context.secondaryApproverEmail)) ||
    (commentUserId !== undefined &&
      context.assignedToId !== undefined &&
      commentUserId === context.assignedToId);

  const matchesCcRecipientList =
    !isKnownRequesterOrApprover &&
    ((commentEmail !== "" && context.ccEmailSet.has(commentEmail)) ||
      (commentUserId !== undefined && context.ccUserIdSet.has(commentUserId)));

  const isCcComment =
    Boolean(comment.isCcUser) ||
    comment.participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.CC_USER ||
    /\bcc\b|cc[\s_-]*user/i.test(normalizedRole) ||
    (!isExplicitNonCcRole &&
      ((context.isOwnComment && context.isCurrentUserCcRole) || matchesCcRecipientList));

  if (isCcComment) {
    return {
      isCcComment: true,
      badgeLabel: "CC User",
      badgeClassName:
        "bg-purple-100 text-purple-800 border border-purple-200",
    };
  }

  if (!rawRoleText) {
    return {
      isCcComment: false,
      badgeLabel: null,
      badgeClassName: "",
    };
  }

  if (normalizedRole === "admin") {
    return {
      isCcComment: false,
      badgeLabel: rawRoleText,
      badgeClassName: "bg-blue-100 text-blue-800 border border-blue-200 uppercase tracking-wider",
    };
  }

  if (normalizedRole.includes("approver")) {
    return {
      isCcComment: false,
      badgeLabel: rawRoleText,
      badgeClassName: "bg-emerald-100 text-emerald-800 border border-emerald-200 uppercase tracking-wider",
    };
  }

  if (normalizedRole.includes("requester")) {
    return {
      isCcComment: false,
      badgeLabel: rawRoleText,
      badgeClassName: "bg-sky-100 text-sky-800 border border-sky-200 uppercase tracking-wider",
    };
  }

  return {
    isCcComment: false,
    badgeLabel: rawRoleText,
    badgeClassName: "bg-slate-200 text-slate-700 uppercase tracking-wider",
  };
};

const getApiValue = (record: RequestApiRecord, ...keys: string[]): unknown => {
  const wantedKeys = new Set(keys.map((key) => key.toLowerCase()));
  const match = Object.entries(record).find(([key, value]) => (
    wantedKeys.has(key.toLowerCase()) && value !== undefined && value !== null
  ));
  return match?.[1];
};

const getApiArray = (record: RequestApiRecord, ...keys: string[]): unknown[] => {
  let value = getApiValue(record, ...keys);
  if (typeof value === "string") {
    try {
      value = JSON.parse(value) as unknown;
    } catch {
      return [];
    }
  }
  return Array.isArray(value) ? value : [];
};

const getRequestLogRecords = (data: unknown): RequestApiRecord[] => {
  let value = data;
  for (let depth = 0; depth < 6; depth += 1) {
    if (typeof value === "string") {
      try {
        value = JSON.parse(value) as unknown;
        continue;
      } catch {
        return [];
      }
    }
    if (Array.isArray(value)) {
      return value.filter(
        (item): item is RequestApiRecord =>
          typeof item === "object" && item !== null && !Array.isArray(item)
      );
    }
    if (!value || typeof value !== "object") return [];

    const record = value as RequestApiRecord;
    const wrapperKey = Object.keys(record).find((key) =>
      ["requestlog", "data", "result", "items"].includes(key.toLowerCase())
    );
    if (wrapperKey) {
      value = record[wrapperKey];
      continue;
    }
    return getApiValue(record, "RequestLogID") !== undefined ? [record] : [];
  }
  return [];
};

const mapActionAttachments = (records: unknown): SupportingDocument[] => {
  if (!records || !Array.isArray(records)) return [];
  const list: SupportingDocument[] = [];
  records.forEach((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return;
    const rec = item as RequestApiRecord;
    const originalName = String(
      getApiValue(rec, "OriginalAttachmentName", "AttachmentName", "originalAttachmentName", "name", "Name") ?? `Attachment-${index + 1}`
    );
    const sizeVal = getApiValue(rec, "AttachmentSize", "attachmentSize", "Size", "size");
    const rawSizeStr = String(sizeVal ?? "0");
    const numericSize = Number(rawSizeStr.replace(/[^0-9.]/g, "")) || 0;
    const bytes = rawSizeStr.toLowerCase().includes("mb") ? numericSize * 1024 * 1024 : numericSize * 1024;
    const rawPath = String(getApiValue(rec, "AttachmentPath", "attachmentPath", "Path", "path") ?? "");
    const pathFileName = rawPath ? rawPath.split(/[/\\]/).pop() || "" : "";
    const rawGuid = String(getApiValue(rec, "AttachmentNameGUID", "attachmentNameGUID", "fileNameGUID", "FileNameGUID") ?? "");
    const fileNameGUID = rawGuid || pathFileName;
    const type = String(getApiValue(rec, "AttachmentFileType", "attachmentFileType", "FileType", "type") ?? "");
    const attachmentId = Number(getApiValue(rec, "AttachmentID", "attachmentID", "ID", "id") ?? index + 1);
    const reqId = Number(getApiValue(rec, "RequestID", "requestID") ?? 0);
    list.push({
      id: String(attachmentId),
      name: originalName,
      size: bytes,
      type,
      url: rawPath,
      path: rawPath,
      fileNameGUID: fileNameGUID || undefined,
      downloadUrl: rawPath,
      requestId: reqId || undefined,
    });
  });
  return list;
};

const mapRequestLog = (data: unknown): TimelineEvent[] =>
  getRequestLogRecords(data).map((item) => {
    const actionName = String(getApiValue(item, "ActionName") ?? "Request updated");
    const statusAttachments = mapActionAttachments(getApiValue(item, "StatusAttachments", "statusAttachments"));
    const clarificationAttachments = mapActionAttachments(getApiValue(item, "ClarificationAttachments", "clarificationAttachments"));
    const reassignmentAttachments = mapActionAttachments(getApiValue(item, "ReassignmentAttachments", "reassignmentAttachments"));

    let attachments: SupportingDocument[] = [];
    const act = actionName.toLowerCase();
    const reqStatus = String(getApiValue(item, "RequestStatus") ?? "").toLowerCase();

    if (act.includes("approve") || act.includes("reject") || reqStatus.includes("approve") || reqStatus.includes("reject")) {
      attachments = statusAttachments;
    } else if (act.includes("clarif") || reqStatus.includes("clarif")) {
      attachments = clarificationAttachments;
    } else if (act.includes("reassign") || act.includes("delegate") || reqStatus.includes("reassign")) {
      attachments = reassignmentAttachments;
    } else {
      if (statusAttachments.length > 0) attachments = statusAttachments;
      else if (clarificationAttachments.length > 0) attachments = clarificationAttachments;
      else if (reassignmentAttachments.length > 0) attachments = reassignmentAttachments;
    }

    return {
      action: actionName,
      by: String(getApiValue(item, "ActionBy") ?? "—"),
      at: String(getApiValue(item, "ActionAt") ?? ""),
      status: String(getApiValue(item, "RequestStatus") ?? ""),
      note: String(getApiValue(item, "ActionReason", "StatusReason", "Reason", "Note") ?? ""),
      actionTypeId: Number(getApiValue(item, "ActionTypeID")) || undefined,
      requestLogId: Number(getApiValue(item, "RequestLogID")) || undefined,
      attachments,
      files: attachments,
    };
  });

function mapRequestDetails(response: unknown, requestId: number): Nomination | null {
  let parsed = response;

  for (let depth = 0; depth < 5; depth += 1) {
    if (typeof parsed === "string") {
      parsed = JSON.parse(parsed);
      continue;
    }
    if (Array.isArray(parsed)) {
      const matched = parsed.find(
        (entry) =>
          entry &&
          typeof entry === "object" &&
          !Array.isArray(entry) &&
          Number(getApiValue(entry as RequestApiRecord, "RequestID", "requestID")) === requestId
      );
      parsed = matched ?? parsed[0];
      continue;
    }
    if (!parsed || typeof parsed !== "object") return null;

    const record = parsed as RequestApiRecord;
    const wrapper = getApiValue(record, "data", "result");
    if (wrapper !== undefined && wrapper !== parsed) {
      parsed = wrapper;
      continue;
    }
    break;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const root = parsed as RequestApiRecord;
  const request = getApiValue(root, "Request");
  const hasNestedRequest = Object.keys(root).some((key) => key.toLowerCase() === "request");
  if (hasNestedRequest && (!request || typeof request !== "object" || Array.isArray(request))) {
    return null;
  }
  const requestRecord =
    request && typeof request === "object" && !Array.isArray(request)
      ? request as RequestApiRecord
      : root;
  if (Object.keys(requestRecord).length === 0) return null;

  const getValue = (...keys: string[]) =>
    getApiValue(requestRecord, ...keys) ?? getApiValue(root, ...keys);
  const actualRequestId = Number(getValue("RequestID")) || requestId;
  const requesterName = String(getValue("RequesterName", "Requester", "RequestedByName") ?? "");
  const requesterEmail = String(getValue("RequesterEmail", "RequestedByEmail") ?? "");
  const requesterDesignation = String(getValue("RequesterDesignation", "Designation") ?? "");
  const requesterOrg = String(getValue("RequesterOrg", "Department", "TenantName", "Entity") ?? "");
  const category = String(getValue("RequestCategory", "RequestCategoryName", "Category") ?? "");
  const assignedTo = String(getValue("PrimaryApproverName", "AssignedTo", "AssignedToName", "AssignedToUserName", "ApproverName") ?? "");
  const assignedToEmail = String(getValue("PrimaryApproverEmail", "AssignedToEmail", "ApproverEmail") ?? "");
  const approverOrg = String(getValue("PrimaryApproverOrg") ?? "");
  const approverDesignation = String(getValue("PrimaryApproverDesignation") ?? "");
  const secondaryApproverName = String(getValue("SecondaryApproverName") ?? "");
  const secondaryApproverEmail = String(getValue("SecondaryApproverEmail") ?? "");
  const secondaryApproverOrg = String(getValue("SecondaryApproverOrg") ?? "");
  const secondaryApproverDesignation = String(getValue("SecondaryApproverDesignation") ?? "");

  // Action-wise attachments mapped from their respective API response properties
  const statusAttachments = mapActionAttachments(
    getApiValue(requestRecord, "StatusAttachments", "statusAttachments") ??
    getApiValue(root, "StatusAttachments", "statusAttachments")
  );
  const clarificationAttachments = mapActionAttachments(
    getApiValue(requestRecord, "ClarificationAttachments", "clarificationAttachments") ??
    getApiValue(root, "ClarificationAttachments", "clarificationAttachments")
  );
  const reassignmentAttachments = mapActionAttachments(
    getApiValue(requestRecord, "ReassignmentAttachments", "reassignmentAttachments") ??
    getApiValue(root, "ReassignmentAttachments", "reassignmentAttachments")
  );

  const clarificationRecords = getApiArray(root, "ClarificationComments")
    .filter((item): item is RequestApiRecord => typeof item === "object" && item !== null && !Array.isArray(item))
    .map((item) => {
      const itemAtts = mapActionAttachments(getApiValue(item, "ClarificationAttachments", "clarificationAttachments"));
      return {
        by: String(getApiValue(item, "ClarifyCommentedBy") ?? "—"),
        text: String(getApiValue(item, "ClarificationDetails") ?? ""),
        at: String(getApiValue(item, "ClarifyCommentedAt") ?? ""),
        files: itemAtts.length > 0 ? itemAtts : clarificationAttachments,
        attachments: itemAtts.length > 0 ? itemAtts : clarificationAttachments,
      };
    })
    .filter((item) => item.text.trim() !== "");

  const reassignmentRecords = getApiArray(root, "RessignmentDetails", "ReassignmentDetails")
    .filter((item): item is RequestApiRecord => typeof item === "object" && item !== null && !Array.isArray(item))
    .map((item) => {
      const itemAtts = mapActionAttachments(getApiValue(item, "ReassignmentAttachments", "reassignmentAttachments"));
      return {
        at: String(getApiValue(item, "AssignedAt") ?? ""),
        fromName: String(getApiValue(item, "AssignedBy") ?? "—"),
        fromEmail: String(getApiValue(item, "AssignedByEmail") ?? ""),
        toName: String(getApiValue(item, "AssignedTo") ?? "—"),
        toEmail: String(getApiValue(item, "AssignedToEmail") ?? ""),
        oldNumber: String(getApiValue(item, "OldRequestNo") ?? ""),
        newNumber: String(getApiValue(item, "NewRequestNo") ?? ""),
        reason: String(getApiValue(item, "ReassignedReason", "StatusReason") ?? ""),
        files: itemAtts.length > 0 ? itemAtts : reassignmentAttachments,
        attachments: itemAtts.length > 0 ? itemAtts : reassignmentAttachments,
      };
    });

  // Base request supporting documents only - NOT substituted for action-specific attachments
  const rawAttachmentRecords = [
    ...getApiArray(
      root,
      "SupportingDocuments",
      "supportingDocuments"
    ),
    ...getApiArray(
      requestRecord,
      "SupportingDocuments",
      "supportingDocuments"
    ),
  ];

  // Deduplicate attachments
  const seenAttachmentKeys = new Set<string>();
  const attachmentRecords: RequestApiRecord[] = [];
  rawAttachmentRecords.forEach((item, index) => {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      const rec = item as RequestApiRecord;
      const key = String(
        getApiValue(rec, "AttachmentID", "attachmentID", "ID") ??
        getApiValue(rec, "AttachmentNameGUID", "fileNameGUID", "FileNameGUID", "attachmentNameGUID") ??
        getApiValue(rec, "OriginalAttachmentName", "AttachmentName", "Name", "originalAttachmentName") ??
        index
      );
      if (!seenAttachmentKeys.has(key)) {
        seenAttachmentKeys.add(key);
        attachmentRecords.push(rec);
      }
    }
  });

  const attachments = attachmentRecords.map((item, index) => {
    const size = getApiValue(item, "AttachmentSize", "Size", "attachmentSize", "fileSize");
    const rawPath = String(
      getApiValue(
        item,
        "AttachmentPath",
        "attachmentPath",
        "Path",
        "path",
        "Url",
        "url",
        "fileUrl"
      ) ?? ""
    );
    const pathFileName = rawPath ? rawPath.split(/[/\\]/).pop() || "" : "";
    const rawGuid = String(
      getApiValue(
        item,
        "AttachmentNameGUID",
        "attachmentNameGUID",
        "fileNameGUID",
        "FileNameGUID",
        "FileGUID",
        "fileGUID",
        "GUID",
        "guid"
      ) ?? ""
    );
    const fileNameGUID = rawGuid || pathFileName;
    const rawName = String(
      getApiValue(
        item,
        "OriginalAttachmentName",
        "originalAttachmentName",
        "AttachmentName",
        "attachmentName",
        "Name",
        "name",
        "FileName",
        "fileName"
      ) ?? ""
    );
    const name = rawName || pathFileName || fileNameGUID || `Attachment-${index + 1}`;
    const type = String(
      getApiValue(
        item,
        "AttachmentFileType",
        "attachmentFileType",
        "FileType",
        "fileType",
        "Type",
        "type"
      ) ?? ""
    );

    return {
      id: String(getApiValue(item, "AttachmentID", "attachmentID", "ID") ?? `attachment-${index}`),
      fileNameGUID,
      name,
      size: Number(String(size ?? "").replace(/[^0-9.]/g, "")) * 1024 || 0,
      type,
      url: rawPath,
      path: rawPath,
    };
  });

  const rawAmount = getValue("ExpectedAmount", "Amount");
  const rawAllocatedAmount = getValue("AllocatedAmount", "AmountBudgeted", "BudgetAllocated");
  const rawVersionNo = String(getValue("VersionNo") ?? "");
  const rawVersion = Number(getValue("Version")) || (rawVersionNo ? parseVersionNumber(rawVersionNo) : 0);
  const ccRecords = getApiArray(root, "CCDetails", "RequestCC", "RequestCc");
  const ccEmail = ccRecords
    .map((item) => item && typeof item === "object"
      ? String(getApiValue(item as RequestApiRecord, "Email", "CCEmail") ?? "")
      : "")
    .filter(Boolean)
    .join(", ");
  const ccUserIds = ccRecords
    .map((item) => item && typeof item === "object"
      ? Number(getApiValue(item as RequestApiRecord, "CCUserID", "UserID", "userId"))
      : 0)
    .filter((id) => Number.isInteger(id) && id > 0);

  const reqStatusStr = String(getValue("RequestStatus", "Status") ?? "");
  const isApproved = reqStatusStr.toLowerCase() === "approved";
  const isRejected = reqStatusStr.toLowerCase() === "rejected";
  const statusBy = String(getValue("StatusBy", "ApprovedBy", "RejectedBy") ?? "");
  const statusReason = String(getValue("StatusReason", "Reason", "ApprovalRemarks", "RejectionRemarks") ?? "");
  const statusAt = String(getValue("StatusAt", "ApprovedAt", "RejectedAt", "UpdatedAt") ?? "");

  const decision: DecisionRecord | undefined = (isApproved || isRejected || statusAttachments.length > 0)
    ? {
      type: isApproved ? "Approved" : "Rejected",
      by: statusBy || assignedTo || "Approver",
      at: statusAt || String(getValue("UpdatedAt") ?? ""),
      reason: statusReason,
      approvalRef: String(getValue("ApprovalRef", "ApprovalReference") ?? ""),
      files: statusAttachments,
      attachments: statusAttachments,
    }
    : undefined;

  const rawParticipantRole = getValue("RequestParticipantRole", "requestParticipantRole");
  const participantRoleId = parseParticipantRoleId(
    getValue("RequestParticipantRoleID", "requestParticipantRoleID")
  );
  const participantRole =
    typeof rawParticipantRole === "string" && rawParticipantRole.trim() !== ""
      ? rawParticipantRole.trim()
      : undefined;

  return {
    id: String(actualRequestId),
    RequestID: actualRequestId,
    number: String(getValue("RequestNo", "RequestNumber") ?? ""),
    RequestParticipantRoleID: participantRoleId,
    RequestParticipantRole: participantRole,
    title: String(getValue("Title") ?? ""),
    category,
    type: category,
    status: String(getValue("RequestStatus", "Status") ?? "") as Nomination["status"],
    amount: rawAmount as number | string | undefined,
    amountBudgeted: rawAllocatedAmount as number | string | undefined,
    budgetAllocated: rawAllocatedAmount as number | string | undefined,
    allocatedAmount: rawAllocatedAmount as number | string | undefined,
    budgeted: String(getValue("BudgetValue", "BudgetedStatus", "BudgetedName", "BudgetStatus") ?? ""),
    isBudgeted: String(getValue("BudgetValue", "BudgetedStatus", "BudgetedName", "BudgetStatus") ?? ""),
    budgetedID: Number(getValue("BudgetedID")) || undefined,
    details: String(getValue("RequestDetails", "Details") ?? ""),
    description: String(getValue("Description") ?? ""),
    promisedDeliverable: String(getValue("Description", "PromisedDeliverable", "ExpectedDeliverable") ?? ""),
    expectedDeliverable: String(getValue("Description", "ExpectedDeliverable", "PromisedDeliverable") ?? ""),
    reason: String(getValue("RequestReason", "Reason") ?? ""),
    businessCase: String(getValue("BusinessCase") ?? ""),
    extraReason: String(getValue("ExtraExpenseReason", "ReasonForExtraExpense") ?? ""),
    reasonForExtraExpense: String(getValue("ExtraExpenseReason", "ReasonForExtraExpense") ?? ""),
    deadline: String(getValue("DeadlineDate", "Deadline") ?? ""),
    department: requesterOrg,
    entity: requesterOrg,
    requesterName,
    requesterDesignation,
    nominee: requesterName,
    requesterEmail,
    nomineeEmail: requesterEmail,
    originalSubmitter: requesterEmail,
    approverName: assignedTo,
    approverEmail: assignedToEmail,
    managerEmail: assignedToEmail,
    approverOrg,
    approverDesignation,
    secondaryApproverName,
    secondaryApproverEmail,
    secondaryApproverOrg,
    secondaryApproverDesignation,
    ccEmail,
    ccUserIds,
    createdAt: String(getValue("SubmissionDate", "CreatedAt") ?? ""),
    submittedDate: String(getValue("SubmissionDate", "SubmittedDate") ?? ""),
    submittedAt: String(getValue("SubmissionDate", "SubmittedAt") ?? ""),
    updatedAt: String(getValue("UpdatedAt", "ModifiedDate") ?? ""),
    version: rawVersion > 0 ? rawVersion : undefined,
    versionNo: rawVersionNo || (rawVersion > 0 ? `Version-${rawVersion}` : undefined),
    modificationCount:
      getModificationCountFromVersionNo(rawVersionNo) ??
      getModificationCountFromVersionNo(rawVersion > 0 ? rawVersion : undefined),
    attachments,
    supportingDocuments: attachments,
    statusAttachments,
    clarificationAttachments,
    reassignmentAttachments,
    decision,
    timeline: [],
    clarifications: clarificationRecords,
    clarification: clarificationRecords.length > 0
      ? {
        by: clarificationRecords[clarificationRecords.length - 1].by,
        text: clarificationRecords[clarificationRecords.length - 1].text,
        at: clarificationRecords[clarificationRecords.length - 1].at,
      }
      : undefined,
    reassignments: reassignmentRecords,
    comments: getApiArray(root, "Comments", "RequestComments") as Nomination["comments"],
    approvalRef: String(getValue("ApprovalRef", "ApprovalReference") ?? ""),
    withdrawReason: String(getValue("WithdrawReason", "WithdrawalReason") ?? ""),
    RequestCategoryID: Number(getValue("RequestCategoryID", "CategoryID")) || undefined,
    StatusID: Number(getValue("StatusID")) || undefined,
    StatusByID: Number(getValue("StatusByID")) || undefined,
    StatusBy: String(getValue("StatusBy") ?? ""),
    StatusReason: String(getValue("StatusReason") ?? ""),
    StatusAt: String(getValue("StatusAt") ?? ""),
    TenantID: Number(getValue("TenantID")) || undefined,
    AssignedToID: Number(getValue("AssignedToID")) || undefined,
    reassignCount: Number(getValue("NoofReassigned")) || 0,
    TotalCount: Number(getValue("TotalCount")) || undefined,
    BudgetValue: getValue("BudgetValue") as string | undefined,
  };
}

const RequestDetailsPage: React.FC<RequestDetailsPageProps> = ({ mode }) => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();

  const [req, setReq] = useState<Nomination | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isRequestLogLoading, setIsRequestLogLoading] = useState(false);
  const isMountedRef = useRef(false);
  const refreshRequestComments = useCallback(async (requestId: number) => {
    const response = await fetchRequestComments({ requestID: requestId });
    if (isApiMutationFailure(response)) {
      throw new Error("The server could not fetch request comments.");
    }
    const comments = mapRequestComments(response, requestId);
    if (isMountedRef.current) {
      setReq((current) => (
        current && Number(current.RequestID ?? current.id) === requestId
          ? { ...current, comments }
          : current
      ));
    }
    return comments;
  }, []);

  // Active modals (OTP modal removed)
  const [modalType, setModalType] = useState<
    "approve" | "reject" | "clarify" | "reassign" | "withdraw" | "remind" | null
  >(null);

  // Modal Form States
  const [approveRemarks, setApproveRemarks] = useState<string>("");
  const [approveError, setApproveError] = useState<string>("");
  const [approveFiles, setApproveFiles] = useState<SupportingDocument[]>([]);
  const [isSubmittingApprove, setIsSubmittingApprove] = useState<boolean>(false);
  const [isUploadingAttachment, setIsUploadingAttachment] = useState(false);

  const [rejectReason, setRejectReason] = useState<string>("");
  const [rejectFiles, setRejectFiles] = useState<SupportingDocument[]>([]);
  const [rejectError, setRejectError] = useState<string>("");
  const [isSubmittingReject, setIsSubmittingReject] = useState<boolean>(false);

  const [clarifyText, setClarifyText] = useState<string>("");
  const [clarifyComments, setClarifyComments] = useState<string>("");
  const [clarifyError, setClarifyError] = useState<string>("");
  const [clarifyFiles, setClarifyFiles] = useState<SupportingDocument[]>([]);
  const [isSubmittingClarify, setIsSubmittingClarify] = useState<boolean>(false);

  // Reassign state
  const [reassignGroup, setReassignGroup] = useState<string>("");
  const [reassignEmail, setReassignEmail] = useState<string>("");
  const [reassignName, setReassignName] = useState<string>("");
  const [reassignDeadline, setReassignDeadline] = useState<string>(minDeadlineISO());
  const todayCutoffISO = formatToISO(new Date());
  const cutoffCalendarBounds = useMemo(() => {
    const todayDate = parseDate(todayCutoffISO) ?? new Date();
    return {
      minDate: todayCutoffISO,
      startMonth: new Date(todayDate.getFullYear(), todayDate.getMonth(), 1),
      endMonth: new Date(todayDate.getFullYear() + 20, 11, 1),
    };
  }, [todayCutoffISO]);
  const [reassignReason, setReassignReason] = useState<string>("");
  const [reassignFiles, setReassignFiles] = useState<SupportingDocument[]>([]);
  const [reassignErrors, setReassignErrors] = useState<Record<string, string>>({});
  const [isSubmittingReassign, setIsSubmittingReassign] = useState<boolean>(false);

  // Supporting attachments download & preview tracking state
  const [downloadingFileKeys, setDownloadingFileKeys] = useState<Record<string, boolean>>({});
  const [previewDoc, setPreviewDoc] = useState<SupportingDocument | null>(null);
  const [isActivityExpanded, setIsActivityExpanded] = useState<boolean>(true);

  const handlePreviewAttachment = (file: SupportingDocument) => {
    const hasIdentifier = Boolean(
      file.fileNameGUID?.trim() ||
      file.url?.trim() ||
      file.path?.trim() ||
      file.dataUrl?.trim() ||
      file.rawFile ||
      file.name?.trim()
    );
    if (!hasIdentifier) {
      toast.error(`No file identifier is available to preview ${file.name || "this attachment"}.`);
      return;
    }
    setPreviewDoc(file);
  };

  const handleDownloadAttachment = async (file: SupportingDocument, index: number) => {
    const fileKey = file.id || file.fileNameGUID || `att-${index}`;
    if (downloadingFileKeys[fileKey]) {
      return; // Prevent duplicate requests while download is in progress
    }

    const guid = file.fileNameGUID?.trim() || "";
    const path = (file.url || file.path || "").trim();
    const pathFileName = path ? path.split(/[/\\]/).pop() || "" : "";
    const originalName = file.name?.trim() || "";

    const primaryIdentifier = guid || pathFileName || path || originalName;
    if (!primaryIdentifier) {
      toast.error(`No file identifier is available to download ${originalName || "this attachment"}.`);
      return;
    }

    const fallbacks: string[] = [];
    if (guid && guid !== primaryIdentifier) fallbacks.push(guid);
    if (pathFileName && pathFileName !== primaryIdentifier) fallbacks.push(pathFileName);
    if (path && path !== primaryIdentifier) fallbacks.push(path);
    if (originalName && originalName !== primaryIdentifier) fallbacks.push(originalName);

    // If primary has no extension, but originalName does, add candidate with extension
    if (!primaryIdentifier.includes(".") && originalName.includes(".")) {
      const ext = originalName.split(".").pop();
      if (ext) fallbacks.push(`${primaryIdentifier}.${ext}`);
    }

    setDownloadingFileKeys((prev) => ({ ...prev, [fileKey]: true }));
    try {
      await downloadUploadedFile(primaryIdentifier, originalName || primaryIdentifier, fallbacks);
      toast.success(`Downloaded ${originalName || primaryIdentifier}.`);
    } catch (error) {
      console.error("Failed to download attachment:", error);
      toast.error(error instanceof Error ? error.message : `Unable to download ${originalName || "attachment"}.`);
    } finally {
      setDownloadingFileKeys((prev) => {
        const next = { ...prev };
        delete next[fileKey];
        return next;
      });
    }
  };

  // Dynamic groups and users for reassign
  const [reassignGroupsList, setReassignGroupsList] = useState<Array<{ TenantID: number; TenantName: string }>>([]);
  const [reassignUsersList, setReassignUsersList] = useState<Array<{ UserID: number; UserName: string; Email: string; TenantName: string }>>([]);

  useEffect(() => {
    let isMounted = true;
    const loadReassignOptions = async () => {
      try {
        const [groupsRes, usersRes] = await Promise.all([fetchGroups(), fetchUsersCC()]);
        if (isMounted) {
          const parsedGroups = parseApiResponse<{ TenantID: number; TenantName: string }>(groupsRes);
          const parsedUsers = parseApiResponse<{ UserID: number; UserName: string; Email: string; TenantName: string }>(usersRes);
          if (parsedGroups.length > 0) setReassignGroupsList(parsedGroups);
          if (parsedUsers.length > 0) setReassignUsersList(parsedUsers);
        }
      } catch (err) {
        console.error("Failed to load reassign dropdowns:", err);
      }
    };
    loadReassignOptions();
    return () => {
      isMounted = false;
    };
  }, []);

  const filteredReassignUsers = useMemo(() => {
    if (!reassignGroup) return [];
    return reassignUsersList.filter(
      (u) => (u.TenantName || "").toLowerCase() === reassignGroup.toLowerCase()
    );
  }, [reassignGroup, reassignUsersList]);

  // Withdraw state
  const [withdrawReason, setWithdrawReason] = useState<string>("");
  const [withdrawError, setWithdrawError] = useState<string>("");

  // Current user info
  const storeUserId = useAuthStore((state) => state.userId);
  const storeUserEmail = useAuthStore((state) => state.userEmail);
  const storeUserRole = useAuthStore((state) => state.userRole);
  const storeUserName = useAuthStore((state) => state.userName);
  const currentUserEmail = (storeUserEmail || "").toLowerCase().trim();
  const currentUserRole = (storeUserRole || "").toLowerCase().trim();
  const currentUserName = storeUserName || "";

  // Dynamic Request Versions from /api/requestversion/{userid}/{requestid}
  const [versionsList, setVersionsList] = useState<RequestVersionItem[]>([]);
  const [selectedVersionNo, setSelectedVersionNo] = useState<string | null>(null);
  const versionFetchIdRef = useRef(0);

  // Sorted versions in descending order: Version-3, Version-2, Version-1
  const sortedVersions = useMemo(() => {
    if (!versionsList || versionsList.length === 0) return [];
    return [...versionsList].sort((a, b) => {
      const numA = parseVersionNumber(a.VersionNo);
      const numB = parseVersionNumber(b.VersionNo);
      return numB - numA;
    });
  }, [versionsList]);

  // The request endpoint contains the latest data; the version endpoint contains historical snapshots.
  const latestVersionNo = useMemo(() => {
    return req?.versionNo || (req?.version ? `Version-${req.version}` : sortedVersions[0]?.VersionNo || "Version-1");
  }, [req?.versionNo, req?.version, sortedVersions]);

  // Include the latest request version even when it is not present in the historical version API response.
  const displayVersions = useMemo(() => {
    const hasLatestVersion = sortedVersions.some((version) => version.VersionNo === latestVersionNo);
    const versions = hasLatestVersion || !req
      ? sortedVersions
      : [...sortedVersions, { VersionNo: latestVersionNo, RequestJSON: {} }];
    if (versions.length === 0) {
      return [{ VersionNo: latestVersionNo, RequestJSON: {} as Record<string, unknown> }];
    }
    return [...versions].sort((a, b) => parseVersionNumber(b.VersionNo) - parseVersionNumber(a.VersionNo));
  }, [sortedVersions, latestVersionNo, req]);

  // Current selected VersionNo (defaults to latest)
  const currentSelectedVersionNo = useMemo(() => {
    if (selectedVersionNo && displayVersions.some((v) => v.VersionNo === selectedVersionNo)) {
      return selectedVersionNo;
    }
    return latestVersionNo;
  }, [selectedVersionNo, displayVersions, latestVersionNo]);

  const isLatestVersion = currentSelectedVersionNo === latestVersionNo;
  const currentVersionIndex = useMemo(() => {
    const idx = displayVersions.findIndex((v) => v.VersionNo === currentSelectedVersionNo);
    return idx >= 0 ? idx : 0;
  }, [displayVersions, currentSelectedVersionNo]);

  const olderVersionNo =
    currentVersionIndex < displayVersions.length - 1
      ? displayVersions[currentVersionIndex + 1]?.VersionNo
      : undefined;
  const newerVersionNo =
    currentVersionIndex > 0
      ? displayVersions[currentVersionIndex - 1]?.VersionNo
      : undefined;

  const ascendingVersions = useMemo(
    () =>
      [...displayVersions].sort(
        (a, b) => parseVersionNumber(a.VersionNo) - parseVersionNumber(b.VersionNo)
      ),
    [displayVersions]
  );

  const currentSelectedVersion = useMemo(() => {
    return parseVersionNumber(currentSelectedVersionNo);
  }, [currentSelectedVersionNo]);
  const latestVersion = useMemo(() => {
    return parseVersionNumber(latestVersionNo);
  }, [latestVersionNo]);

  // Active version snapshot data based on selected version's RequestJSON
  const activeData = useMemo(() => {
    if (!req) return null;
    if (currentSelectedVersionNo === latestVersionNo) return req;
    if (versionsList.length === 0) return req;

    const matchedVersion = versionsList.find((v) => v.VersionNo === currentSelectedVersionNo);
    if (!matchedVersion) return req;

    let jsonRecord: Record<string, unknown> | null = null;
    if (typeof matchedVersion.RequestJSON === "string") {
      try {
        jsonRecord = JSON.parse(matchedVersion.RequestJSON);
      } catch (err) {
        console.error("Failed to parse RequestJSON string:", err);
      }
    } else if (typeof matchedVersion.RequestJSON === "object" && matchedVersion.RequestJSON !== null) {
      jsonRecord = matchedVersion.RequestJSON as Record<string, unknown>;
    }

    if (!jsonRecord) return req;

    // Map CCDetails
    const ccRecords = Array.isArray(jsonRecord.CCDetails) ? jsonRecord.CCDetails : [];
    const ccEmail = ccRecords.length > 0
      ? ccRecords
        .map((c: Record<string, unknown>) => c.ccEmail || c.Email || c.CCEmail)
        .filter(Boolean)
        .join(", ")
      : req.ccEmail;
    const ccUserIds = ccRecords.length > 0
      ? ccRecords
        .map((c: Record<string, unknown>) => Number(c.CCUserID ?? c.UserID ?? c.userID ?? 0))
        .filter((id) => Number.isInteger(id) && id > 0)
      : req.ccUserIds;

    // Map AttachmentDetails
    const rawAtts = Array.isArray(jsonRecord.AttachmentDetails)
      ? jsonRecord.AttachmentDetails
      : Array.isArray(jsonRecord.Attachments)
        ? jsonRecord.Attachments
        : null;

    let mappedAttachments = req.attachments;
    if (rawAtts) {
      mappedAttachments = rawAtts.map((att: Record<string, unknown>, idx: number) => {
        const rawPath = String(att.AttachmentPath ?? att.Path ?? att.Url ?? "");
        const pathFileName = rawPath ? rawPath.split(/[/\\]/).pop() || "" : "";
        const rawGuid = String(att.AttachmentNameGUID ?? att.fileNameGUID ?? att.FileNameGUID ?? "");
        const fileNameGUID = rawGuid || pathFileName;
        const name = String(att.OriginalAttachmentName ?? att.AttachmentName ?? att.Name ?? pathFileName ?? fileNameGUID ?? `Attachment-${idx + 1}`);
        const size = att.AttachmentSize ?? att.Size ?? "0";
        const type = String(att.AttachmentFileType ?? att.FileType ?? "");

        return {
          id: String(att.AttachmentID ?? `att-${idx}`),
          fileNameGUID,
          name,
          size: Number(String(size).replace(/[^0-9.]/g, "")) * 1024 || 0,
          type,
          url: rawPath,
          path: rawPath,
        };
      });
    }

    const versionNum = parseVersionNumber(matchedVersion.VersionNo);
    const rawAmount = jsonRecord.ExpectedAmount !== undefined ? jsonRecord.ExpectedAmount : req.amount;
    const rawAllocated = jsonRecord.AllocatedAmount !== undefined ? jsonRecord.AllocatedAmount : req.allocatedAmount;
    const rawDesc = String(jsonRecord.Description ?? req.description ?? "");

    const statusAttachments = jsonRecord.StatusAttachments !== undefined
      ? mapActionAttachments(jsonRecord.StatusAttachments)
      : req.statusAttachments;
    const clarificationAttachments = jsonRecord.ClarificationAttachments !== undefined
      ? mapActionAttachments(jsonRecord.ClarificationAttachments)
      : req.clarificationAttachments;
    const reassignmentAttachments = jsonRecord.ReassignmentAttachments !== undefined
      ? mapActionAttachments(jsonRecord.ReassignmentAttachments)
      : req.reassignmentAttachments;

    const activeDecision = req.decision
      ? {
        ...req.decision,
        files: statusAttachments && statusAttachments.length > 0 ? statusAttachments : req.decision.files,
        attachments: statusAttachments && statusAttachments.length > 0 ? statusAttachments : req.decision.attachments,
      }
      : undefined;

    return {
      ...req,
      number: String(jsonRecord.RequestNo ?? req.number ?? ""),
      title: String(jsonRecord.Title ?? req.title ?? ""),
      details: String(jsonRecord.RequestDetails ?? req.details ?? ""),
      description: rawDesc,
      promisedDeliverable: rawDesc || req.promisedDeliverable,
      expectedDeliverable: rawDesc || req.expectedDeliverable,
      reason: String(jsonRecord.RequestReason ?? req.reason ?? ""),
      businessCase: String(jsonRecord.RequestReason ?? req.businessCase ?? ""),
      extraReason: String(jsonRecord.ExtraExpenseReason ?? req.extraReason ?? ""),
      reasonForExtraExpense: String(jsonRecord.ExtraExpenseReason ?? req.reasonForExtraExpense ?? ""),
      amount: rawAmount,
      amountBudgeted: rawAllocated,
      budgetAllocated: rawAllocated,
      allocatedAmount: rawAllocated,
      budgeted: String(jsonRecord.BudgetValue ?? req.budgeted ?? ""),
      isBudgeted: String(jsonRecord.BudgetValue ?? req.isBudgeted ?? ""),
      budgetedID: Number(jsonRecord.BudgetedID) || req.budgetedID,
      category: String(jsonRecord.RequestCategory ?? req.category ?? ""),
      type: String(jsonRecord.RequestCategory ?? req.type ?? ""),
      deadline: String(jsonRecord.DeadlineDate ?? req.deadline ?? ""),
      ccEmail,
      ccUserIds,
      attachments: mappedAttachments,
      supportingDocuments: mappedAttachments,
      statusAttachments,
      clarificationAttachments,
      reassignmentAttachments,
      decision: activeDecision || req.decision,
      version: versionNum,
      versionNo: matchedVersion.VersionNo,
    };
  }, [req, versionsList, currentSelectedVersionNo, latestVersionNo]);

  // Previous version snapshot for strikethrough comparison
  const prevVersionData = useMemo(() => {
    if (!req || versionsList.length <= 1) return null;
    const currentIndex = versionsList.findIndex((v) => v.VersionNo === currentSelectedVersionNo);
    if (currentIndex < 0 || currentIndex >= versionsList.length - 1) return null;
    const prevItem = versionsList[currentIndex + 1];
    if (!prevItem?.RequestJSON) return null;

    let jsonRecord: Record<string, unknown> | null = null;
    if (typeof prevItem.RequestJSON === "string") {
      try {
        jsonRecord = JSON.parse(prevItem.RequestJSON);
      } catch {
        return null;
      }
    } else if (typeof prevItem.RequestJSON === "object" && prevItem.RequestJSON !== null) {
      jsonRecord = prevItem.RequestJSON as Record<string, unknown>;
    }
    if (!jsonRecord) return null;

    const rawDesc = String(jsonRecord.Description ?? "");
    return {
      title: String(jsonRecord.Title ?? ""),
      details: String(jsonRecord.RequestDetails ?? ""),
      description: rawDesc,
      promisedDeliverable: rawDesc,
      expectedDeliverable: rawDesc,
      reason: String(jsonRecord.RequestReason ?? ""),
      businessCase: String(jsonRecord.RequestReason ?? ""),
      extraReason: String(jsonRecord.ExtraExpenseReason ?? ""),
      reasonForExtraExpense: String(jsonRecord.ExtraExpenseReason ?? ""),
      category: String(jsonRecord.RequestCategory ?? ""),
      type: String(jsonRecord.RequestCategory ?? ""),
      amount: jsonRecord.ExpectedAmount,
      budgeted: String(jsonRecord.BudgetValue ?? ""),
      budgetAllocated: jsonRecord.AllocatedAmount,
      amountBudgeted: jsonRecord.AllocatedAmount,
      version: parseVersionNumber(prevItem.VersionNo),
      versionNo: prevItem.VersionNo,
    };
  }, [req, versionsList, currentSelectedVersionNo]);

  // Facebook-Style Comment Form States
  const [commentText, setCommentText] = useState<string>("");
  const [replyingTo, setReplyingTo] = useState<RequestComment | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editCommentText, setEditCommentText] = useState<string>("");
  const [isSubmittingComment, setIsSubmittingComment] = useState<boolean>(false);

  // Check comment permission using nominationService backend rule (locked on historical versions)
  const commentPermission = useMemo(() => {
    if (!req) return { allowed: false, isCC: false, reason: "Loading permissions..." };
    if (!isLatestVersion) {
      return {
        allowed: false,
        isCC: false,
        reason: `Commenting is locked for historical version V${currentSelectedVersion}. Switch to V${latestVersion} to post comments.`,
      };
    }
    return nominationService.canUserComment(req, currentUserEmail, currentUserRole);
  }, [req, isLatestVersion, currentSelectedVersion, latestVersion, currentUserEmail, currentUserRole]);

  // Handle post comment
  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!req || !isLatestVersion) return;
    const text = commentText.trim();
    if (!text) {
      toast.error("Please enter a comment.");
      return;
    }

    setIsSubmittingComment(true);
    try {
      const requestId = Number(req.RequestID ?? req.id);
      const userId = Number(storeUserId);
      if (!Number.isInteger(requestId) || requestId <= 0) {
        throw new Error("Invalid request ID.");
      }
      if (!Number.isInteger(userId) || userId <= 0) {
        throw new Error("A valid logged-in user ID is required to post a comment.");
      }
      const parentCommentId = replyingTo ? Number(replyingTo.id) : null;
      if (parentCommentId !== null && (!Number.isInteger(parentCommentId) || parentCommentId <= 0)) {
        throw new Error("The selected reply target has an invalid comment ID.");
      }

      const payload: SaveRequestCommentsPayload = {
        RequestCommentID: 0,
        RequestID: requestId,
        ParentCommentID: parentCommentId,
        CommentedBy: userId,
        CommentsText: text,
        CreatedBy: userId,
        UpdatedBy: userId,
      };
      const result = await saveRequestComment(payload);
      if (isApiMutationFailure(result)) {
        throw new Error("The server could not save the comment.");
      }
      setCommentText("");
      setReplyingTo(null);
      try {
        await refreshRequestComments(requestId);
        toast.success("Comment posted successfully.");
      } catch (refreshError) {
        console.error("Comment saved, but refreshing comments failed:", refreshError);
        toast.warning("Comment saved, but the comments could not be refreshed.");
      }
    } catch (error) {
      console.error("Save Request Comment Error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to post comment.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Handle save edited comment
  const handleSaveEditComment = async (comment: RequestComment) => {
    if (!req || !isLatestVersion) return;
    const text = editCommentText.trim();
    if (!text) {
      toast.error("Comment cannot be empty.");
      return;
    }
    const requestId = Number(req.RequestID ?? req.id);
    const commentId = Number(comment.id);
    const userId = Number(storeUserId);
    if (!Number.isInteger(requestId) || requestId <= 0 || !Number.isInteger(commentId) || commentId <= 0) {
      toast.error("The request or comment ID is invalid.");
      return;
    }
    if (!Number.isInteger(userId) || userId <= 0) {
      toast.error("A valid logged-in user ID is required to update a comment.");
      return;
    }

    setIsSubmittingComment(true);
    try {
      const parentCommentId = comment.parentId ? Number(comment.parentId) : null;
      const payload: SaveRequestCommentsPayload = {
        RequestCommentID: commentId,
        RequestID: requestId,
        ParentCommentID: parentCommentId,
        CommentedBy: comment.commentedBy || userId,
        CommentsText: text,
        CreatedBy: comment.createdBy || comment.commentedBy || userId,
        UpdatedBy: userId,
      };
      const result = await updateRequestComment(requestId, payload);
      if (isApiMutationFailure(result)) {
        throw new Error("The server could not update the comment.");
      }
      setEditingCommentId(null);
      setEditCommentText("");
      try {
        await refreshRequestComments(requestId);
        toast.success("Comment updated.");
      } catch (refreshError) {
        console.error("Comment updated, but refreshing comments failed:", refreshError);
        toast.warning("Comment updated, but the comments could not be refreshed.");
      }
    } catch (error) {
      console.error("Update Request Comment Error:", error);
      toast.error(error instanceof Error ? error.message : "Failed to update comment.");
    } finally {
      setIsSubmittingComment(false);
    }
  };

  // Back navigation target derived directly from route mode/path
  const navSource = useMemo<{ page: string; label: string; url: string }>(() => {
    if (
      mode === "my-requests" ||
      location.pathname.startsWith("/my-request") ||
      location.pathname.startsWith("/my-nominations")
    ) {
      return {
        page: "my-requests",
        label: "My Requests",
        url: "/my-request",
      };
    }
    return {
      page: "dashboard",
      label: "Dashboard",
      url: "/dashboard",
    };
  }, [mode, location.pathname]);

  const loadData = useCallback(async () => {
    versionFetchIdRef.current += 1;
    if (isMountedRef.current) {
      setLoading(true);
      setReq(null);
    }

    const requestId = Number(id);
    const userId = Number(storeUserId || 0);
    if (!Number.isInteger(requestId) || requestId <= 0) {
      console.error("Invalid request ID.");
      if (isMountedRef.current) {
        setLoading(false);
        toast.error("Invalid request ID.");
      }
      return;
    }
    if (!Number.isInteger(userId) || userId <= 0) {
      console.error("Missing or invalid logged-in user ID.");
      if (isMountedRef.current) {
        setLoading(false);
        toast.error("Missing or invalid logged-in user ID.");
      }
      return;
    }

    try {
      const [response, versionRes] = await Promise.all([
        fetchRequests(userId, requestId),
        fetchRequestVersions(userId, requestId).catch((err) => {
          console.warn("Failed to fetch request versions:", err);
          return [] as RequestVersionItem[];
        }),
      ]);
      const item = mapRequestDetails(response, requestId);
      if (item) {
        try {
          item.comments = await refreshRequestComments(requestId);
        } catch (commentError) {
          console.error("Failed to fetch request comments:", commentError);
          toast.error("Unable to load request comments.");
        }
      }
      if (isMountedRef.current) setReq(item);

      const parsedVersions = parseApiResponse<RequestVersionItem>(versionRes);
      if (Array.isArray(parsedVersions) && parsedVersions.length > 0) {
        const sorted = [...parsedVersions].sort((a, b) => {
          const numA = parseVersionNumber(a.VersionNo);
          const numB = parseVersionNumber(b.VersionNo);
          return numB - numA;
        });
        if (isMountedRef.current) {
          setVersionsList(sorted);
          setSelectedVersionNo(item?.versionNo || sorted[0].VersionNo);
        }
      } else if (isMountedRef.current) {
        setVersionsList([]);
        setSelectedVersionNo(item?.versionNo || null);
      }
    } catch (error) {
      console.error("Failed to fetch request details:", error);
      if (isMountedRef.current) {
        setReq(null);
        toast.error("Unable to fetch request details.");
      }
    } finally {
      if (isMountedRef.current) setLoading(false);
    }
  }, [id, storeUserId, refreshRequestComments]);

  const handleVersionChange = async (versionNo: string) => {
    setSelectedVersionNo(versionNo);
    const fetchId = ++versionFetchIdRef.current;
    const requestId = Number(id);
    const userId = Number(storeUserId || 0);

    if (!Number.isInteger(requestId) || requestId <= 0 || !Number.isInteger(userId) || userId <= 0) {
      console.error("Cannot fetch request version without valid request and user IDs.");
      toast.error("Unable to load the selected request version.");
      return;
    }

    if (versionNo === latestVersionNo) {
      try {
        const response = await fetchRequests(userId, requestId);
        const latestRequest = mapRequestDetails(response, requestId);
        if (!latestRequest) {
          throw new Error("The server did not return the latest request.");
        }
        if (!isMountedRef.current || fetchId !== versionFetchIdRef.current) return;

        setReq((current) => ({
          ...latestRequest,
          comments: current?.comments ?? latestRequest.comments,
          timeline: current?.timeline ?? latestRequest.timeline,
        }));
        setSelectedVersionNo(latestRequest.versionNo || versionNo);
      } catch (error) {
        console.error("Failed to fetch the latest request:", error);
        if (isMountedRef.current && fetchId === versionFetchIdRef.current) {
          toast.error("Unable to load the latest request.");
        }
      }
      return;
    }

    try {
      const response = await fetchRequestVersions(userId, requestId, versionNo);
      const selectedVersion = parseApiResponse<RequestVersionItem>(response)
        .find((version) => version.VersionNo === versionNo);

      if (!selectedVersion) {
        throw new Error(`The server did not return ${versionNo}.`);
      }
      if (!isMountedRef.current || fetchId !== versionFetchIdRef.current) return;

      setVersionsList((current) => current.map((version) => (
        version.VersionNo === versionNo ? selectedVersion : version
      )));
    } catch (error) {
      console.error(`Failed to fetch request version ${versionNo}:`, error);
      if (isMountedRef.current && fetchId === versionFetchIdRef.current) {
        toast.error("Unable to load the selected request version.");
      }
    }
  };

  useEffect(() => {
    isMountedRef.current = true;
    void loadData();

    const handleUpdate = () => {
      void loadData();
    };
    window.addEventListener("easyapprove_nominations_updated", handleUpdate);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener("easyapprove_nominations_updated", handleUpdate);
    };
  }, [id, mode, location.pathname, loadData]);

  const requestLogRequestId = Number(req?.RequestID ?? req?.id ?? 0);

  useEffect(() => {
    if (!requestLogRequestId) {
      setIsRequestLogLoading(false);
      return;
    }

    const requestId = requestLogRequestId;
    const userId = Number(storeUserId || 0);
    if (!Number.isInteger(requestId) || requestId <= 0 || !Number.isInteger(userId) || userId <= 0) {
      setIsRequestLogLoading(false);
      return;
    }

    let isCurrent = true;
    setIsRequestLogLoading(true);
    setReq((current) => (
      current && Number(current.RequestID ?? current.id) === requestId && current.timeline?.length
        ? { ...current, timeline: [] }
        : current
    ));

    const loadRequestLog = async () => {
      try {
        const response = await fetchRequestLog(userId, requestId, String(currentSelectedVersion));
        if (isApiMutationFailure(response)) {
          throw new Error("The server could not fetch request activity.");
        }
        const timeline = mapRequestLog(response);
        if (isCurrent) {
          setReq((current) => (
            current && Number(current.RequestID ?? current.id) === requestId
              ? { ...current, timeline }
              : current
          ));
        }
      } catch (error) {
        console.error("Failed to fetch request activity:", error);
        if (isCurrent) toast.error("Unable to load request activity.");
      } finally {
        if (isCurrent) setIsRequestLogLoading(false);
      }
    };

    void loadRequestLog();
    return () => {
      isCurrent = false;
    };
  }, [requestLogRequestId, storeUserId, currentSelectedVersion]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="flex items-center gap-3 text-slate-500 text-sm">
          <i className="fa-solid fa-circle-notch fa-spin text-lg text-emerald-600"></i>
          Loading request details...
        </div>
      </div>
    );
  }

  if (!req) {
    return (
      <div className="max-w-2xl mx-auto my-12 p-8 text-center bg-white rounded-2xl border border-slate-200 shadow-sm">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-rose-50 text-rose-500 flex items-center justify-center text-2xl">
          <i className="fa-solid fa-triangle-exclamation"></i>
        </div>
        <h2 className="text-xl font-bold text-slate-800">Request Not Found</h2>
        <p className="text-sm text-slate-500 mt-2">
          Unable to locate request record <span className="font-mono font-bold">{id}</span>.
        </p>
        <button
          type="button"
          onClick={() => navigate(navSource.url)}
          className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition"
        >
          <i className="fa-solid fa-arrow-left"></i> Back to {navSource.label}
        </button>
      </div>
    );
  }

  // Active record for the selected version
  const effectiveItem = activeData || req;
  const modificationCount = req.modificationCount;
  const canModifyRequest = modificationCount !== undefined && modificationCount < 3;
  const requestComments = req.comments || effectiveItem.comments || [];

  // Financial calculations based on selected version
  const expectedAmount = Number(effectiveItem.amount) || 0;
  const budgetAllocated =
    effectiveItem.budgeted === "No"
      ? 0
      : Number(
        effectiveItem.amountBudgeted !== undefined && effectiveItem.amountBudgeted !== null
          ? effectiveItem.amountBudgeted
          : effectiveItem.budgetAllocated !== undefined && effectiveItem.budgetAllocated !== null
            ? effectiveItem.budgetAllocated
            : effectiveItem.amount
      ) || 0;
  const budgetVariance = expectedAmount - budgetAllocated;
  const isOverBudget = effectiveItem.budgeted !== "No" && expectedAmount > budgetAllocated;

  // Previous version financial figures for strikethrough comparison
  const prevExpectedAmount = prevVersionData ? Number(prevVersionData.amount) || 0 : null;
  const prevBudgetAllocated = prevVersionData
    ? prevVersionData.budgeted === "No"
      ? 0
      : Number(
        prevVersionData.amountBudgeted !== undefined && prevVersionData.amountBudgeted !== null
          ? prevVersionData.amountBudgeted
          : prevVersionData.budgetAllocated !== undefined && prevVersionData.budgetAllocated !== null
            ? prevVersionData.budgetAllocated
            : prevVersionData.amount
      ) || 0
    : null;
  const prevBudgetVariance =
    prevExpectedAmount !== null && prevBudgetAllocated !== null ? prevExpectedAmount - prevBudgetAllocated : null;

  // Status flags for the selected version
  const currentStatus = effectiveItem.status || req.status;
  const normalizedStatus = String(currentStatus || "").toLowerCase().trim();
  const isPending = normalizedStatus.includes("pending")
  const isClarify = normalizedStatus.includes("clarif");
  const isUnderMod =
    normalizedStatus.includes("modification") ||
    normalizedStatus.includes("modify");
  const isWithdrawn = normalizedStatus.includes("withdraw");

  const participantRoleId = parseParticipantRoleId(
    effectiveItem.RequestParticipantRoleID ?? req.RequestParticipantRoleID
  );
  const isRequesterRole =
    participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.REQUESTER;
  const isApproverRole =
    participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.APPROVER;
  const isCcUserRole =
    participantRoleId === REQUEST_PARTICIPANT_ROLE_IDS.CC_USER;
  const isApprovalDetailsRoute =
    mode === "approvals" || location.pathname.startsWith("/approvals");

  const ccEmailSet = new Set(
    (effectiveItem.ccEmail || req.ccEmail || "")
      .split(",")
      .map((value) => value.trim().toLowerCase())
      .filter(Boolean)
  );
  const ccUserIdSet = new Set<number>([
    ...(req.ccUserIds || []),
    ...(effectiveItem.ccUserIds || []),
  ]);
  const approvalCommentRoleContextBase = {
    isCurrentUserCcRole: isCcUserRole,
    ccEmailSet,
    ccUserIdSet,
    requesterEmail: (effectiveItem.requesterEmail || req.requesterEmail || "")
      .trim()
      .toLowerCase(),
    approverEmail: (effectiveItem.approverEmail || req.approverEmail || "")
      .trim()
      .toLowerCase(),
    secondaryApproverEmail: (
      effectiveItem.secondaryApproverEmail ||
      req.secondaryApproverEmail ||
      ""
    )
      .trim()
      .toLowerCase(),
    assignedToId: effectiveItem.AssignedToID ?? req.AssignedToID,
  };

  const renderApprovalCommentBubble = (
    comment: RequestComment,
    isReply = false
  ) => {
    const currentUserIdNum = Number(storeUserId);
    const isOwnComment = isCurrentUserComment(
      comment,
      currentUserEmail,
      currentUserIdNum
    );
    const canManage =
      isOwnComment ||
      comment.commentedBy === currentUserIdNum ||
      currentUserRole === "admin";
    const isEditing = editingCommentId === comment.id;
    const roleMeta = getApprovalCommentRoleMeta(comment, {
      ...approvalCommentRoleContextBase,
      isOwnComment,
    });

    const avatarToneClass = isOwnComment
      ? "bg-gradient-to-tr from-emerald-600 to-teal-600 text-white"
      : roleMeta.isCcComment
        ? "bg-gradient-to-tr from-purple-600 to-violet-600 text-white"
        : isReply
          ? "bg-gradient-to-tr from-slate-600 to-slate-800 text-white"
          : "bg-gradient-to-tr from-blue-600 to-indigo-600 text-white";

    const bubbleToneClass = isOwnComment
      ? "rounded-2xl rounded-tr-sm bg-emerald-50/90 border border-emerald-200/90 text-slate-800"
      : roleMeta.isCcComment
        ? "rounded-2xl rounded-tl-sm bg-purple-50/45 border border-purple-200/90 text-slate-800"
        : "rounded-2xl rounded-tl-sm bg-white border border-slate-200/80 text-slate-800";

    const replySideClass = isReply
      ? isOwnComment
        ? "pr-3 sm:pr-5 border-r-2 border-emerald-300/80 mr-1.5 sm:mr-2.5"
        : "pl-3 sm:pl-5 border-l-2 border-sky-200/80 ml-1.5 sm:ml-2.5"
      : "";

    return (
      <div key={comment.id} className={replySideClass}>
        <div
          className={`flex items-start gap-2.5 ${isOwnComment ? "flex-row-reverse justify-start" : "justify-start"
            }`}
        >
          <div
            className={`${isReply ? "w-6 h-6 text-[10px]" : "w-8 h-8 text-xs"
              } rounded-full font-bold flex items-center justify-center shrink-0 shadow-xs ${avatarToneClass}`}
          >
            {getInitials(comment.authorName)}
          </div>

          <div
            className={`flex flex-col min-w-0 max-w-[85%] sm:max-w-[78%] ${isOwnComment ? "items-end" : "items-start"
              }`}
          >
            <div
              className={`max-w-full shadow-2xs transition ${isReply ? "px-3 py-2 text-xs" : "px-3.5 py-2.5 text-xs"
                } ${bubbleToneClass} ${isEditing ? "w-full min-w-[220px] sm:min-w-[260px]" : ""
                }`}
            >
              <div
                className={`flex items-center gap-1.5 sm:gap-2 flex-wrap ${isReply ? "mb-0.5" : "mb-1"
                  }`}
              >
                <span className="font-bold text-slate-900 text-xs">
                  {comment.authorName}
                </span>
                {roleMeta.badgeLabel && (
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 shrink-0 ${roleMeta.isCcComment
                      ? "rounded-full tracking-wide"
                      : "rounded"
                      } ${roleMeta.badgeClassName}`}
                  >
                    {roleMeta.badgeLabel}
                  </span>
                )}
                <span
                  className={`${isReply ? "text-[9px]" : "text-[10px]"
                    } text-slate-400 font-mono`}
                >
                  {fmtDateTime(comment.createdAt)}
                </span>
                {comment.updatedAt && (
                  <span className="text-[10px] text-slate-400 italic">
                    (edited)
                  </span>
                )}
              </div>

              {isEditing ? (
                <div className="mt-2 space-y-2">
                  <textarea
                    value={editCommentText}
                    onChange={(e) => setEditCommentText(e.target.value)}
                    rows={2}
                    className="w-full text-xs p-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    autoFocus
                  />
                  <div className="flex items-center gap-1.5 justify-end">
                    <button
                      type="button"
                      onClick={() => setEditingCommentId(null)}
                      className="px-2.5 py-1 rounded text-[11px] text-slate-500 hover:bg-slate-200 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveEditComment(comment)}
                      disabled={isSubmittingComment}
                      className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px] hover:bg-emerald-700 cursor-pointer shadow-xs"
                    >
                      Save
                    </button>
                  </div>
                </div>
              ) : (
                <div className="whitespace-pre-wrap leading-relaxed text-slate-800 break-words [overflow-wrap:anywhere] text-left">
                  {comment.text}
                </div>
              )}
            </div>

            {!isEditing && isLatestVersion && (
              <div
                className={`flex items-center gap-3 ${isReply ? "text-[10px] mt-0.5" : "text-[11px] mt-1"
                  } font-semibold text-slate-500 ${isOwnComment ? "justify-end mr-1.5" : "justify-start ml-1.5"
                  }`}
              >
                {!isReply && commentPermission.allowed && (
                  <button
                    type="button"
                    onClick={() => {
                      setReplyingTo(comment);
                      setEditingCommentId(null);
                    }}
                    className="hover:text-blue-600 cursor-pointer"
                  >
                    Reply
                  </button>
                )}
                {canManage && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCommentId(comment.id);
                      setEditCommentText(comment.text);
                      if (!isReply) setReplyingTo(null);
                    }}
                    className="hover:text-slate-800 cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  // Clarification events from timeline
  const clarifyEvents = effectiveItem.clarifications?.length
    ? effectiveItem.clarifications.map((item) => ({
      by: item.by,
      at: item.at,
      note: item.text,
      attachments: item.files || item.attachments || [],
    }))
    : (effectiveItem.timeline || []).filter(
      (ev: TimelineEvent) =>
        ev.action === "Clarification Requested" ||
        ev.action === "Clarification Provided" ||
        ev.action?.toLowerCase().includes("clarification")
    );

  // Copy ID
  const handleCopyId = () => {
    const text = req.number || req.id;
    navigator.clipboard?.writeText(text);
    toast.success(`Request ID ${text} copied to clipboard`);
  };

  // Map supporting documents to the required saveRequestActions attachment structure
  const mapSupportingDocsToAttachments = (
    docs: SupportingDocument[],
    requestId: number,
    userId: number
  ): RequestActionAttachmentPayload[] => {
    if (!docs || docs.length === 0) return [];
    return docs.map((doc) => {
      const rawSize = typeof doc.size === "number" ? doc.size : Number(doc.size) || 0;
      const formattedSize = `${Math.max(1, Math.round(rawSize / 1024))} KB`;
      const ext = doc.name.split(".").pop()?.toLowerCase() || "";
      let mimeType = doc.type || "";
      if (!mimeType || mimeType === "application/octet-stream") {
        if (ext === "pdf") mimeType = "application/pdf";
        else if (ext === "png") mimeType = "image/png";
        else if (ext === "jpg" || ext === "jpeg") mimeType = "image/jpeg";
        else if (ext === "doc") mimeType = "application/msword";
        else if (ext === "docx") mimeType = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
        else if (ext === "xls") mimeType = "application/vnd.ms-excel";
        else if (ext === "xlsx") mimeType = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
        else mimeType = "application/octet-stream";
      }

      const guid =
        doc.fileNameGUID ||
        (doc.id && !doc.id.startsWith("att-")
          ? doc.id
          : typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
            ? crypto.randomUUID()
            : (doc.id || `guid-${Date.now()}`));

      const path =
        doc.url ||
        doc.dataUrl ||
        `/Uploads/${requestId}/${encodeURIComponent(doc.name).replace(/%20/g, "_")}`;

      return {
        requestID: requestId,
        attachmentTypeID: 0,
        originalAttachmentName: doc.name,
        attachmentFileType: mimeType,
        attachmentSize: formattedSize,
        attachmentNameGUID: guid,
        attachmentPath: path,
        createdBy: userId,
        updatedBy: userId,
      };
    });
  };

  const getActionRequestId = (): number => {
    const routeRequestId = Number(id);
    const requestId = Number(req.RequestID ?? (routeRequestId > 0 ? routeRequestId : req.id));
    return Number.isInteger(requestId) && requestId > 0 ? requestId : 0;
  };

  // Approve Submit (Direct - No OTP)
  const handleApproveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveRemarks.trim()) {
      setApproveError("Please enter approval remarks.");
      return;
    }
    setIsSubmittingApprove(true);
    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      setApproveError("Request not found.");
      setIsSubmittingApprove(false);
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;

    try {
      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: approveRemarks.trim(),
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: mapSupportingDocsToAttachments(approveFiles, apiRequestId, currentUserId),
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.APPROVE, payload);
      if (!isRequestActionSuccess(result)) throw new Error("Request not found or approval could not be saved.");
    } catch (err) {
      console.error("Save Approve Action Error:", err);
      setApproveError(err instanceof Error ? err.message : "Approval could not be saved.");
      setIsSubmittingApprove(false);
      return;
    }

    setIsSubmittingApprove(false);
    setModalType(null);
    setApproveFiles([]);
    setApproveError("");
    toast.success("Approved");
    loadData();
  };

  // Reject Submit
  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectReason.trim()) {
      setRejectError("Please provide a clear rejection reason.");
      return;
    }
    setIsSubmittingReject(true);
    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      setRejectError("Request not found.");
      setIsSubmittingReject(false);
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;

    try {
      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: rejectReason.trim(),
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: mapSupportingDocsToAttachments(rejectFiles, apiRequestId, currentUserId),
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.REJECT, payload);
      if (!isRequestActionSuccess(result)) throw new Error("Request not found or rejection could not be saved.");
    } catch (err) {
      console.error("Save Reject Action Error:", err);
      setRejectError(err instanceof Error ? err.message : "Rejection could not be saved.");
      setIsSubmittingReject(false);
      return;
    }

    setIsSubmittingReject(false);
    setModalType(null);
    setRejectFiles([]);
    setRejectError("");
    toast.success(`Request ${req.number || req.id} has been rejected.`);
    loadData();
  };

  // Clarify Submit (Direct - No OTP)
  const handleClarifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarifyText.trim()) {
      setClarifyError("Please enter your clarification inquiry.");
      return;
    }
    setIsSubmittingClarify(true);
    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      setClarifyError("Request not found.");
      setIsSubmittingClarify(false);
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;

    try {
      const reason = clarifyComments.trim()
        ? `${clarifyText.trim()} - ${clarifyComments.trim()}`
        : clarifyText.trim();

      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: reason,
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: mapSupportingDocsToAttachments(clarifyFiles, apiRequestId, currentUserId),
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.CLARIFICATION, payload);
      if (!isRequestActionSuccess(result)) throw new Error("Request not found or clarification could not be saved.");
    } catch (err) {
      console.error("Save Clarification Action Error:", err);
      setClarifyError(err instanceof Error ? err.message : "Clarification could not be saved.");
      setIsSubmittingClarify(false);
      return;
    }

    setIsSubmittingClarify(false);
    setModalType(null);
    setClarifyText("");
    setClarifyComments("");
    setClarifyError("");
    setClarifyFiles([]);
    toast.warning(`Clarification requested from ${req.nominee || "—"}.`);
    loadData();
  };

  // Reassign Group Change
  const handleReassignGroupChange = (group: string) => {
    setReassignGroup(group);
    setReassignEmail("");
    setReassignName("");
    setReassignErrors({});
  };

  // Reassign Email Change
  const handleReassignEmailChange = (email: string) => {
    setReassignEmail(email);
    const match = reassignUsersList.find((a) => a.Email.toLowerCase() === email.toLowerCase());
    if (match) {
      setReassignName(match.UserName);
    } else {
      setReassignName("");
    }
    setReassignErrors((prev) => ({ ...prev, email: "" }));
  };

  // Reassign Submit
  const handleReassignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (!reassignGroup) errs.group = "Please select an approver group.";
    if (!reassignEmail) errs.email = "Please select an approver email.";
    if (!reassignName) errs.name = "Approver name must be populated.";
    if (!reassignDeadline) {
      errs.deadline = "Please select a revised deadline date.";
    } else {
      const selectedCutoff = parseDate(reassignDeadline);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      if (!selectedCutoff) {
        errs.deadline = "Please select a valid revised deadline date.";
      } else if (selectedCutoff < today) {
        errs.deadline = "Revised approval cutoff date cannot be in the past.";
      }
    }
    if (!reassignReason.trim()) errs.reason = "Please enter a reassignment reason.";

    if (Object.keys(errs).length > 0) {
      setReassignErrors(errs);
      return;
    }

    setIsSubmittingReassign(true);
    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      setReassignErrors({ form: "Request not found." });
      setIsSubmittingReassign(false);
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;
    const match = reassignUsersList.find((a) => a.Email.toLowerCase() === reassignEmail.toLowerCase());
    const assignedToId = match?.UserID ? Number(match.UserID) : 0;

    try {
      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: reassignReason.trim(),
          updatedBy: currentUserId,
          assignedTo: assignedToId,
          assignedBy: currentUserId,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: mapSupportingDocsToAttachments(reassignFiles, apiRequestId, currentUserId),
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.DELEGATED, payload);
      if (!isRequestActionSuccess(result)) {
        throw new Error("Request not found or reassignment could not be saved.");
      }
    } catch (err) {
      console.error("Save Delegated Action Error:", err);
      setReassignErrors({ form: err instanceof Error ? err.message : "Reassignment could not be saved." });
      setIsSubmittingReassign(false);
      return;
    }

    setIsSubmittingReassign(false);
    setModalType(null);
    setReassignFiles([]);
    setReassignErrors({});
    toast.success(`Approval delegated to ${reassignName}.`);
    // Refresh after closing modal so refresh errors never override a saved reassignment
    try {
      await loadData();
    } catch (refreshError) {
      console.error("Post-reassignment UI refresh failed:", refreshError);
    }
  };

  // Withdraw Submit
  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!withdrawReason.trim()) {
      setWithdrawError("Please enter a mandatory withdrawal reason.");
      return;
    }
    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      setWithdrawError("Request not found.");
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;

    try {
      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: withdrawReason.trim(),
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: [],
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.WITHDRAW, payload);
      if (!isRequestActionSuccess(result)) throw new Error("Request not found or withdrawal could not be saved.");
    } catch (err) {
      console.error("Save Withdraw Action Error:", err);
      setWithdrawError(err instanceof Error ? err.message : "Withdrawal could not be saved.");
      return;
    }

    setModalType(null);
    setWithdrawError("");
    toast.warning(`Request ${req.number || req.id} has been withdrawn.`);
    loadData();
  };

  // Remind Submit
  const handleRemindSubmit = async () => {
    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      toast.error("Request not found.");
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;

    try {
      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: req.approverName
            ? `Reminder alert sent to approver ${req.approverName}`
            : "Approver reminder alert dispatched",
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: [],
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.REMAINDER_INT, payload);
      if (!isRequestActionSuccess(result)) throw new Error("Request not found or reminder could not be saved.");
    } catch (err) {
      console.error("Save Remainder Action Error:", err);
      toast.error(err instanceof Error ? err.message : "Reminder could not be saved.");
      return;
    }

    setModalType(null);
    toast.success(`Reminder recorded for ${req.approverName || "approver"}.`);
  };

  // Reopen for modify
  const handleStartModify = async () => {
    if (modificationCount === undefined) {
      toast.error("Unable to verify the modification limit. Please refresh and try again.");
      return;
    }
    if (modificationCount >= 3) {
      toast.error("This request has reached the maximum of 3 modification attempts.");
      return;
    }

    const apiRequestId = getActionRequestId();
    if (apiRequestId <= 0) {
      toast.error("Request not found.");
      return;
    }
    const currentUserId = storeUserId && storeUserId > 0 ? Number(storeUserId) : 2;

    try {
      const payload: SaveRequestActionsPayload = {
        requestAction: {
          requestID: apiRequestId,
          statusBy: currentUserId,
          statusReason: "Request reopened for requester modification",
          updatedBy: currentUserId,
          assignedTo: 0,
          assignedBy: 0,
          assignedAt: new Date().toISOString(),
          createdBy: 0,
        },
        attachments: [],
      };

      const result = await saveRequestActions(REQUEST_ACTION_TYPES.UNDER_MODIFICATION, payload);
      if (!isRequestActionSuccess(result)) throw new Error("Request not found or modification action could not be saved.");
    } catch (err) {
      console.error("Save Under Modification Action Error:", err);
      toast.error(err instanceof Error ? err.message : "Modification action could not be saved.");
      return;
    }

    navigate(`/modify/${req.RequestID || req.id}`);
  };

  return (
    <div className="w-full  p-2.5 sm:p-4 md:p-5">
      {/* =========================================================================
          SINGLE COMPACT UNIFIED CARD
          Combines Header, Overview, Budget, Attachments, Profiles, Timeline & Actions
          ========================================================================= */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 sm:p-5 space-y-4">
        {/* 1. Header Toolbar: Breadcrumb, Meta Badges & Direct Action Buttons */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          {/* Left: Navigation & Key Identifiers */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => navigate(navSource.url)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer"
            >
              <i className="fa-solid fa-arrow-left text-[11px]"></i> Back
            </button>
            <span className="text-slate-300">/</span>

            {/* Request ID Badge with Copy Button */}
            <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-800 flex items-center gap-1">
              <span>{req.number || req.id}</span>
              <button
                type="button"
                onClick={handleCopyId}
                className="text-slate-400 hover:text-slate-700 cursor-pointer ml-0.5"
                title="Copy Request ID"
              >
                <i className="fa-regular fa-copy text-[10px]"></i>
              </button>
            </span>

            {/* Status Badge */}
            <StatusBadge status={effectiveItem.status} size="sm" />

            {(effectiveItem.deadline || req.deadline) && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-300 shadow-2xs ring-1 ring-amber-200/60">
                <i className="fa-regular fa-calendar text-[11px] text-amber-600"></i> Due: {fmtDate(effectiveItem.deadline || req.deadline)}
              </span>
            )}

            {/* Horizontal Version Navigation immediately next to the Due Date badge */}
            <div
              role="group"
              aria-label="Version navigation"
              className="inline-flex flex-wrap items-center gap-1 p-0.5 rounded-lg border border-slate-200 bg-slate-50/90 text-[11px] font-semibold shadow-2xs max-w-full"
            >
              <button
                type="button"
                onClick={() => {
                  if (olderVersionNo) void handleVersionChange(olderVersionNo);
                }}
                disabled={!olderVersionNo}
                aria-label="Previous version"
                title={olderVersionNo ? `Previous version (${olderVersionNo})` : "Oldest version"}
                className="p-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-white transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {ascendingVersions.map((v) => {
                const isActive = v.VersionNo === currentSelectedVersionNo;
                return (
                  <button
                    key={v.VersionNo}
                    type="button"
                    onClick={() => {
                      if (!isActive) void handleVersionChange(v.VersionNo);
                    }}
                    aria-current={isActive ? "true" : undefined}
                    className={`px-2 py-0.5 rounded-md transition cursor-pointer whitespace-nowrap ${isActive
                      ? isLatestVersion
                        ? "bg-emerald-600 text-white shadow-2xs"
                        : "bg-amber-600 text-white shadow-2xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-white"
                      }`}
                  >
                    {v.VersionNo}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  if (newerVersionNo) void handleVersionChange(newerVersionNo);
                }}
                disabled={isLatestVersion || !newerVersionNo}
                aria-label="Next version"
                title={newerVersionNo && !isLatestVersion ? `Next version (${newerVersionNo})` : "Latest version"}
                className="p-1 rounded-md text-slate-600 hover:text-slate-900 hover:bg-white transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-transparent shrink-0"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* 2. Request Title */}
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-base sm:text-lg lg:text-xl font-extrabold text-slate-900 tracking-tight break-words">
            {effectiveItem.title}
          </h1>
          {isCcUserRole && (
            <span
              className="inline-flex items-center px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wide bg-emerald-600 hover:bg-emerald-700 text-white border border-slate-200 shrink-0"
              title={effectiveItem.RequestParticipantRole || req.RequestParticipantRole || "CC User"}
            >
              CC
            </span>
          )}
        </div>

        {/* Historical Version Read-Only Banner */}
        {!isLatestVersion && (
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <i className="fa-solid fa-clock-rotate-left text-amber-600 text-base shrink-0"></i>
              <div>
                <span className="font-bold">Viewing Historical Version {currentSelectedVersionNo} (Read-Only)</span>
                <p className="text-amber-800 text-[11px] mt-0.5">
                  Historical version record is preserved for audit compliance. Modifying and sign-off actions are locked.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedVersionNo(latestVersionNo)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs transition cursor-pointer self-start sm:self-auto shrink-0 shadow-2xs"
            >
              <i className="fa-solid fa-arrow-rotate-right text-[10px]"></i> View Latest ({latestVersionNo})
            </button>
          </div>
        )}

        {/* 3. Status Banners (compactly embedded inside single card) */}
        {/* Modification Required Banner */}
        {isUnderMod && (
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs">
            <div className="flex items-center gap-2 font-bold">
              <i className="fa-solid fa-pen-ruler text-blue-600"></i>
              <span>Request Reopened for Requester Modification</span>
              {isRequesterRole && latestVersion >= 4 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold whitespace-nowrap">
                  <i className="fa-solid fa-circle-info text-amber-600"></i>
                  This request has reached the maximum of 4 versions. Please create a new request for further changes.
                </span>
              )}
            </div>
            <p className="text-blue-800 mt-0.5">
              Active approver sign-offs are paused. The requester is preparing Revision v
              {(latestVersion || 1) + 1}. Outdated revisions cannot be approved.
            </p>
          </div>
        )}

        {/* Clarification Banner */}
        {isClarify && effectiveItem.clarification && (
          <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs">
            <div className="flex items-center justify-between flex-wrap gap-1 font-bold">
              <span className="flex items-center gap-1.5">
                <i className="fa-solid fa-circle-question text-blue-600"></i>
                <span>Clarification Inquiry from {effectiveItem.clarification.by}</span>
              </span>
              <span className="text-[11px] opacity-75 font-mono">{fmtDateTime(effectiveItem.clarification.at)}</span>
            </div>
            <div className="mt-1 text-blue-800 whitespace-pre-wrap leading-relaxed">
              {effectiveItem.clarification.text}
            </div>
            {effectiveItem.clarification.comments && (
              <div className="mt-1.5 pt-1.5 border-t border-blue-200/60 text-blue-800/90 whitespace-pre-wrap leading-relaxed">
                <span className="font-semibold text-blue-900">Additional Comments:</span>{" "}
                {effectiveItem.clarification.comments}
              </div>
            )}
          </div>
        )}

        {/* Decision Banner (Approved / Rejected) */}
        {effectiveItem.decision && (
          <div
            className={`p-3 rounded-lg text-xs ${effectiveItem.decision.type === "Approved"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-900"
              : "bg-rose-50 border border-rose-200 text-rose-900"
              }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-1 font-bold">
              <span className="flex items-center gap-1.5">
                <i
                  className={`fa-solid ${effectiveItem.decision.type === "Approved"
                    ? "fa-circle-check text-emerald-600"
                    : "fa-circle-xmark text-rose-600"
                    }`}
                ></i>
                <span>
                  {effectiveItem.decision.type === "Approved" ? "Approved" : "Formally Rejected"}{" "}
                  by {effectiveItem.decision.by}
                </span>
              </span>
              <span className="text-[11px] opacity-75 font-mono">{fmtDateTime(effectiveItem.decision.at)}</span>
            </div>
            {effectiveItem.approvalRef && (
              <div className="mt-1 font-mono text-[11px] font-bold px-2 py-0.5 bg-white/70 rounded border border-emerald-200 inline-block">
                Audit Approval Reference: {effectiveItem.approvalRef}
              </div>
            )}
            <div className="mt-1 whitespace-pre-wrap leading-relaxed">{effectiveItem.decision.reason}</div>
            {effectiveItem.decision.files && effectiveItem.decision.files.length > 0 && (
              <div className={`mt-2 pt-1.5 border-t ${effectiveItem.decision.type === "Approved" ? "border-emerald-200/60" : "border-rose-200/60"}`}>
                <span className="font-bold block mb-1">
                  {effectiveItem.decision.type === "Approved" ? "Supporting Approval Documents:" : "Supporting Rejection Documents:"}
                </span>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  {effectiveItem.decision.files.map((file: SupportingDocument, idx: number) => {
                    const fileKey = file.id || file.fileNameGUID || `decision-file-${idx}`;
                    const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                    return (
                      <div
                        key={fileKey}
                        className={`flex items-center justify-between p-1.5 rounded bg-white border text-xs shadow-2xs ${effectiveItem.decision?.type === "Approved" ? "border-emerald-200" : "border-rose-200"
                          }`}
                      >
                        <div
                          className="flex items-center gap-2 min-w-0 cursor-pointer group flex-1"
                          onClick={() => !isDownloading && handleDownloadAttachment(file, idx)}
                          title={`Click to download ${file.name}`}
                        >
                          <i className={`fa-regular fa-file-lines shrink-0 ${effectiveItem.decision?.type === "Approved" ? "text-emerald-600" : "text-rose-600"
                            }`}></i>
                          <div className="min-w-0 flex-1">
                            <span className="truncate font-medium text-slate-800 block group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                              {file.name}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              {((file.size || 0) / 1024).toFixed(1)} KB
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={() => handleDownloadAttachment(file, idx)}
                          className="px-2 py-0.5 text-[11px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 ml-2 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                          title={`Download ${file.name}`}
                        >
                          {isDownloading ? (
                            <>
                              <i className="fa-solid fa-circle-notch fa-spin text-[10px]"></i>
                              <span className="text-[10px]">Downloading...</span>
                            </>
                          ) : (
                            <>
                              <i className="fa-solid fa-download text-[10px]"></i>
                              <span className="text-[10px]">Download</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Withdrawn Banner */}
        {isWithdrawn && (
          <div className="p-3 rounded-lg bg-slate-700 border border-slate-800 text-white text-xs">
            <div className="flex items-center justify-between flex-wrap gap-1">
              <span className="font-bold flex items-center gap-1.5 text-slate-100">
                <i className="fa-solid fa-ban text-slate-300"></i> Formally Withdrawn by Requester
              </span>
              <span className="text-slate-300 font-mono text-[11px]">{fmtDateTime(effectiveItem.updatedAt || req.updatedAt)}</span>
            </div>
            <div className="mt-1 text-slate-200 bg-slate-800/80 p-2 rounded border border-slate-600/60 leading-relaxed">
              <span className="font-bold text-white">Mandatory Withdrawal Reason:</span> "
              {effectiveItem.withdrawReason || req.withdrawReason || "—"}"
            </div>
          </div>
        )}

        {/* 4. Compact Two-Column Responsive Layout (No outer cards, unified within main card) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 pt-1">
          {/* ===================== LEFT COLUMN (Overview, Budget, Attachments) ===================== */}
          <div className="lg:col-span-7 space-y-3.5">
            {/* Request Overview & Justification */}
            <div className="rounded-lg border border-slate-200/90 p-3.5 bg-slate-50/40 space-y-2.5">
              {/* Details of Request */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-0.5">
                  Details of Request
                </span>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {effectiveItem.details || effectiveItem.description || effectiveItem.title}
                  {prevVersionData && (prevVersionData.details || prevVersionData.description || prevVersionData.title) &&
                    (prevVersionData.details || prevVersionData.description || prevVersionData.title) !== (effectiveItem.details || effectiveItem.description || effectiveItem.title) && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-600 block mb-0.5">
                          Previous Value ({prevVersionData.versionNo || `V${currentSelectedVersion - 1}`}):
                        </span>
                        <span className="line-through text-slate-400 italic whitespace-pre-wrap">
                          {prevVersionData.details || prevVersionData.description || prevVersionData.title}
                        </span>
                      </div>
                    )}
                </div>
              </div>

              {/* Promised / Expected Deliverable */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-0.5">
                  Promised / Expected Deliverable
                </span>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {effectiveItem.promisedDeliverable || effectiveItem.expectedDeliverable || "—"}
                  {prevVersionData && (prevVersionData.promisedDeliverable || prevVersionData.expectedDeliverable) &&
                    (prevVersionData.promisedDeliverable || prevVersionData.expectedDeliverable) !== (effectiveItem.promisedDeliverable || effectiveItem.expectedDeliverable) && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-600 block mb-0.5">
                          Previous Value ({prevVersionData.versionNo || `V${currentSelectedVersion - 1}`}):
                        </span>
                        <span className="line-through text-slate-400 italic whitespace-pre-wrap">
                          {prevVersionData.promisedDeliverable || prevVersionData.expectedDeliverable}
                        </span>
                      </div>
                    )}
                </div>
              </div>

              {/* Reason for Requirement */}
              <div>
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wide block mb-0.5">
                  Operational &amp; Commercial Justification
                </span>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200/80 text-xs text-slate-800 whitespace-pre-wrap leading-relaxed">
                  {effectiveItem.reason || effectiveItem.businessCase || "—"}
                  {prevVersionData && (prevVersionData.reason || prevVersionData.businessCase) &&
                    (prevVersionData.reason || prevVersionData.businessCase) !== (effectiveItem.reason || effectiveItem.businessCase) && (
                      <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-600 block mb-0.5">
                          Previous Value ({prevVersionData.versionNo || `V${currentSelectedVersion - 1}`}):
                        </span>
                        <span className="line-through text-slate-400 italic whitespace-pre-wrap">
                          {prevVersionData.reason || prevVersionData.businessCase}
                        </span>
                      </div>
                    )}
                </div>
              </div>

              {/* Metadata strip */}
              <div className="grid grid-cols-4 gap-2 pt-2 border-t border-slate-200/70 text-[11px]">
                <div>
                  <span className="text-slate-500 block">Approval Category</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {prevVersionData && (prevVersionData.type || prevVersionData.category) &&
                      (prevVersionData.type || prevVersionData.category) !== (effectiveItem.type || effectiveItem.category) && (
                        <span className="line-through text-slate-400">{prevVersionData.type || prevVersionData.category}</span>
                      )}
                    <span className="font-bold text-slate-800">{effectiveItem.type || effectiveItem.category || "—"}</span>
                  </div>
                </div>
                <div>
                  <span className="text-slate-500 block">Initial Submission</span>
                  <span className="font-medium text-slate-800">
                    {effectiveItem.submittedDate || fmtDate(effectiveItem.submittedAt || effectiveItem.createdAt || req.createdAt)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Active Version</span>
                  <span className={`font-semibold ${isLatestVersion ? "text-emerald-700" : "text-amber-700"}`}>
                    {currentSelectedVersionNo} {isLatestVersion ? "(Latest)" : "(Read-Only)"}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 block">Due Date</span>
                  <span className="font-bold text-amber-800">
                    {(effectiveItem.deadline)}
                  </span>
                </div>
              </div>
            </div>

            {/* Budget & Financial Analysis */}
            <div className="rounded-lg border border-slate-200/90 p-3.5 bg-slate-50/40 space-y-2.5">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <i className="fa-solid fa-coins text-amber-600"></i> Budget &amp; Financial Analysis
                </h2>
                <span
                  className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded border ${isOverBudget
                    ? "text-rose-600 bg-rose-50 border-rose-200"
                    : "text-emerald-600 bg-emerald-50 border-emerald-200"
                    }`}
                >
                  {isOverBudget ? "Exceeds Allocated Budget" : "Within Budget Allocation"}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">
                    Requested Amount (Incl. Tax)
                  </span>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    {prevExpectedAmount !== null && prevExpectedAmount !== expectedAmount && (
                      <span className="font-mono text-xs text-slate-400 line-through">
                        {fmtINR(prevExpectedAmount)}
                      </span>
                    )}
                    <span className="font-mono text-sm sm:text-base font-extrabold text-slate-900 block truncate">
                      {fmtINR(expectedAmount)}
                    </span>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">
                    Allocated Budget
                  </span>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    {prevBudgetAllocated !== null && prevBudgetAllocated !== budgetAllocated && (
                      <span className="font-mono text-xs text-slate-400 line-through">
                        {prevVersionData?.budgeted === "No" ? "None (₹ 0)" : fmtINR(prevBudgetAllocated)}
                      </span>
                    )}
                    <span className="font-mono text-sm sm:text-base font-bold text-slate-800 block truncate">
                      {effectiveItem.budgeted === "No"
                        ? "None (₹ 0)"
                        : fmtINR(budgetAllocated)}
                    </span>
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                  <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block mb-0.5">
                    Budget Variance
                  </span>
                  <div className="flex items-baseline gap-1.5 flex-wrap">
                    {prevBudgetVariance !== null && prevBudgetVariance !== budgetVariance && (
                      <span className="font-mono text-xs text-slate-400 line-through">
                        {prevBudgetVariance > 0 ? "+" + fmtINR(prevBudgetVariance) : fmtINR(prevBudgetVariance)}
                      </span>
                    )}
                    <span
                      className={`font-mono text-sm sm:text-base font-bold block truncate ${budgetVariance > 0 ? "text-rose-600" : "text-emerald-600"
                        }`}
                    >
                      {budgetVariance > 0 ? "+" + fmtINR(budgetVariance) : fmtINR(budgetVariance)}
                    </span>
                  </div>
                </div>
              </div>

              {isOverBudget && (
                <div className="pt-2 border-t border-slate-200/70 text-xs">
                  <span className="font-bold text-slate-600 block mb-0.5">Extra Expense Justification:</span>
                  <div className="p-2 rounded bg-white border border-slate-200/80 text-slate-700 leading-relaxed">
                    {effectiveItem.reasonForExtraExpense ||
                      effectiveItem.extraReason ||
                      "Expense exceeds pre-approved budget line items due to customized specifications and scope requirements."}
                  </div>
                </div>
              )}
            </div>

            {/* Supporting Attachments */}
            <div className="rounded-lg border border-slate-200/90 p-3.5 bg-slate-50/40 space-y-2">
              <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <i className="fa-solid fa-paperclip text-blue-600"></i> Supporting Attachments
                </h2>
                <span className="text-[11px] text-slate-500 font-semibold">
                  {effectiveItem.attachments ? effectiveItem.attachments.length : 0} of 4 uploaded
                </span>
              </div>

              {effectiveItem.attachments && effectiveItem.attachments.length > 0 ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {effectiveItem.attachments.map((file: SupportingDocument, idx: number) => {
                    const fileKey = file.id || file.fileNameGUID || `file-${idx}`;
                    const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                    return (
                      <div
                        key={fileKey}
                        className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 transition text-xs"
                      >
                        <div
                          className="flex items-center gap-2 min-w-0 flex-1 cursor-pointer group"
                          onClick={() => !isDownloading && handleDownloadAttachment(file, idx)}
                          title={`Click to download ${file.name}`}
                        >
                          <div className="w-7 h-7 rounded bg-blue-50 text-blue-600 flex items-center justify-center font-bold text-xs flex-shrink-0 group-hover:bg-blue-100 transition">
                            <i className="fa-regular fa-file-lines"></i>
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 truncate text-xs group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                              {file.name}
                            </div>
                            <div className="text-[10px] text-slate-400 font-mono">
                              {((file.size || 0) / 1024).toFixed(1)} KB
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0 ml-2">
                          <button
                            type="button"
                            onClick={() => handlePreviewAttachment(file)}
                            className="px-2 py-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:bg-emerald-50 rounded border border-emerald-200 flex items-center gap-1 transition cursor-pointer"
                            title={`Preview ${file.name}`}
                          >
                            <Eye size={13} />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            disabled={isDownloading}
                            onClick={() => handleDownloadAttachment(file, idx)}
                            className="px-2.5 py-1 text-[11px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                            title={`Download ${file.name}`}
                          >
                            {isDownloading ? (
                              <>
                                <i className="fa-solid fa-circle-notch fa-spin"></i>
                                <span>Downloading...</span>
                              </>
                            ) : (
                              <>
                                <i className="fa-solid fa-download"></i>
                                <span>Download</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-3 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg">
                  No supporting attachments uploaded for this request.
                </div>
              )}
            </div>

            {/* Clarification Comments (if any) */}
            {clarifyEvents.length > 0 && (
              <div className="rounded-lg border border-slate-200/90 p-3.5 bg-slate-50/40 space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <i className="fa-solid fa-comments text-amber-500"></i> Clarification Comments
                  </h2>
                  <span className="text-[11px] text-slate-500 font-semibold">
                    {clarifyEvents.length} comment{clarifyEvents.length > 1 ? "s" : ""}
                  </span>
                </div>
                <div className="space-y-2">
                  {clarifyEvents.map((ev: { by?: string; at?: string | number; note?: string; attachments?: SupportingDocument[] }, idx: number) => {
                    const eventAtts = ev.attachments || [];
                    return (
                      <div key={idx} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs">
                        <div className="flex items-center justify-between flex-wrap gap-1 mb-1">
                          <span className="font-bold text-slate-800">{ev.by}</span>
                          <span className="text-[10px] text-slate-400 font-mono">{fmtDateTime(ev.at)}</span>
                        </div>
                        <div className="text-slate-700 whitespace-pre-wrap leading-relaxed">{ev.note}</div>
                        {eventAtts.length > 0 && (
                          <div className="mt-2 pt-1.5 border-t border-slate-100">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                              Attachments:
                            </span>
                            <div className="grid gap-1 sm:grid-cols-2">
                              {eventAtts.map((file: SupportingDocument, aIdx: number) => {
                                const fileKey = file.id || file.fileNameGUID || `clarif-att-${idx}-${aIdx}`;
                                const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                                return (
                                  <div
                                    key={fileKey}
                                    className="flex items-center justify-between p-1.5 rounded bg-slate-50 border border-slate-200 text-xs"
                                  >
                                    <div
                                      className="flex items-center gap-1.5 min-w-0 cursor-pointer group flex-1"
                                      onClick={() => !isDownloading && handleDownloadAttachment(file, aIdx)}
                                      title={`Click to download ${file.name}`}
                                    >
                                      <i className="fa-regular fa-file text-amber-600 shrink-0"></i>
                                      <div className="min-w-0 flex-1">
                                        <span className="truncate font-medium text-slate-800 block text-[11px] group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                                          {file.name}
                                        </span>
                                        <span className="text-[9px] text-slate-400 font-mono">
                                          {((file.size || 0) / 1024).toFixed(1)} KB
                                        </span>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isDownloading}
                                      onClick={() => handleDownloadAttachment(file, aIdx)}
                                      className="px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 ml-1.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                                      title={`Download ${file.name}`}
                                    >
                                      {isDownloading ? (
                                        <i className="fa-solid fa-circle-notch fa-spin"></i>
                                      ) : (
                                        <i className="fa-solid fa-download"></i>
                                      )}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {effectiveItem.clarificationAttachments && effectiveItem.clarificationAttachments.length > 0 && !clarifyEvents.some((e: { attachments?: SupportingDocument[] }) => e.attachments && e.attachments.length > 0) && (
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                        Clarification Attachments:
                      </span>
                      <div className="grid gap-1 sm:grid-cols-2">
                        {effectiveItem.clarificationAttachments.map((file: SupportingDocument, aIdx: number) => {
                          const fileKey = file.id || file.fileNameGUID || `clarif-top-att-${aIdx}`;
                          const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                          return (
                            <div
                              key={fileKey}
                              className="flex items-center justify-between p-1.5 rounded bg-slate-50 border border-slate-200 text-xs"
                            >
                              <div
                                className="flex items-center gap-1.5 min-w-0 cursor-pointer group flex-1"
                                onClick={() => !isDownloading && handleDownloadAttachment(file, aIdx)}
                                title={`Click to download ${file.name}`}
                              >
                                <i className="fa-regular fa-file text-amber-600 shrink-0"></i>
                                <div className="min-w-0 flex-1">
                                  <span className="truncate font-medium text-slate-800 block text-[11px] group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                                    {file.name}
                                  </span>
                                  <span className="text-[9px] text-slate-400 font-mono">
                                    {((file.size || 0) / 1024).toFixed(1)} KB
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isDownloading}
                                onClick={() => handleDownloadAttachment(file, aIdx)}
                                className="px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 ml-1.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                                title={`Download ${file.name}`}
                              >
                                {isDownloading ? (
                                  <i className="fa-solid fa-circle-notch fa-spin"></i>
                                ) : (
                                  <i className="fa-solid fa-download"></i>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Delegation & Reassignment History (if any) */}
            {effectiveItem.reassignments && effectiveItem.reassignments.length > 0 && (
              <div className="rounded-lg border border-slate-200/90 p-3.5 bg-slate-50/40 space-y-2">
                <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                    <i className="fa-solid fa-arrow-right-arrow-left text-indigo-600"></i> Delegation &amp; Reassignment
                  </h2>
                  <span className="text-[11px] text-slate-500 font-mono">
                    {effectiveItem.reassignCount ?? effectiveItem.reassignments.length} of 3 used
                  </span>
                </div>
                <div className="space-y-2">
                  {effectiveItem.reassignments.map((r: ReassignmentItem, idx: number) => {
                    const rAtts = r.attachments || r.files || [];
                    return (
                      <div key={idx} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs">
                        <div className="flex items-center justify-between text-slate-500 font-mono text-[10px] mb-1">
                          <span>{fmtDateTime(r.at)}</span>
                          {(r.oldNumber || r.newNumber) && (
                            <span className="font-bold text-slate-700">
                              {r.oldNumber} → {r.newNumber}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-800 font-medium">
                          <span className="text-slate-500">From:</span> <b>{r.fromName}</b>
                          <i className="fa-solid fa-arrow-right text-[10px] text-slate-400 mx-1.5"></i>
                          <span className="text-slate-500">To:</span> <b>{r.toName}</b>
                        </div>
                        {r.reason && <div className="text-slate-600 mt-1 italic">"{r.reason}"</div>}
                        {rAtts.length > 0 && (
                          <div className="mt-2 pt-1.5 border-t border-slate-100">
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                              Attachments:
                            </span>
                            <div className="grid gap-1 sm:grid-cols-2">
                              {rAtts.map((file: SupportingDocument, aIdx: number) => {
                                const fileKey = file.id || file.fileNameGUID || `reassign-att-${idx}-${aIdx}`;
                                const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                                return (
                                  <div
                                    key={fileKey}
                                    className="flex items-center justify-between p-1.5 rounded bg-slate-50 border border-slate-200 text-xs"
                                  >
                                    <div
                                      className="flex items-center gap-1.5 min-w-0 cursor-pointer group flex-1"
                                      onClick={() => !isDownloading && handleDownloadAttachment(file, aIdx)}
                                      title={`Click to download ${file.name}`}
                                    >
                                      <i className="fa-regular fa-file text-indigo-600 shrink-0"></i>
                                      <div className="min-w-0 flex-1">
                                        <span className="truncate font-medium text-slate-800 block text-[11px] group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                                          {file.name}
                                        </span>
                                        <span className="text-[9px] text-slate-400 font-mono">
                                          {((file.size || 0) / 1024).toFixed(1)} KB
                                        </span>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      disabled={isDownloading}
                                      onClick={() => handleDownloadAttachment(file, aIdx)}
                                      className="px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 ml-1.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                                      title={`Download ${file.name}`}
                                    >
                                      {isDownloading ? (
                                        <i className="fa-solid fa-circle-notch fa-spin"></i>
                                      ) : (
                                        <i className="fa-solid fa-download"></i>
                                      )}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                  {effectiveItem.reassignmentAttachments && effectiveItem.reassignmentAttachments.length > 0 && !effectiveItem.reassignments.some((r: ReassignmentItem) => (r.attachments && r.attachments.length > 0) || (r.files && r.files.length > 0)) && (
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block mb-1">
                        Reassignment Attachments:
                      </span>
                      <div className="grid gap-1 sm:grid-cols-2">
                        {effectiveItem.reassignmentAttachments.map((file: SupportingDocument, aIdx: number) => {
                          const fileKey = file.id || file.fileNameGUID || `reassign-top-att-${aIdx}`;
                          const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                          return (
                            <div
                              key={fileKey}
                              className="flex items-center justify-between p-1.5 rounded bg-slate-50 border border-slate-200 text-xs"
                            >
                              <div
                                className="flex items-center gap-1.5 min-w-0 cursor-pointer group flex-1"
                                onClick={() => !isDownloading && handleDownloadAttachment(file, aIdx)}
                                title={`Click to download ${file.name}`}
                              >
                                <i className="fa-regular fa-file text-indigo-600 shrink-0"></i>
                                <div className="min-w-0 flex-1">
                                  <span className="truncate font-medium text-slate-800 block text-[11px] group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                                    {file.name}
                                  </span>
                                  <span className="text-[9px] text-slate-400 font-mono">
                                    {((file.size || 0) / 1024).toFixed(1)} KB
                                  </span>
                                </div>
                              </div>
                              <button
                                type="button"
                                disabled={isDownloading}
                                onClick={() => handleDownloadAttachment(file, aIdx)}
                                className="px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 ml-1.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                                title={`Download ${file.name}`}
                              >
                                {isDownloading ? (
                                  <i className="fa-solid fa-circle-notch fa-spin"></i>
                                ) : (
                                  <i className="fa-solid fa-download"></i>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}


          </div>

          {/* ===================== RIGHT COLUMN (Profiles, History & Comments) ===================== */}
          <div className="lg:col-span-5 min-w-0 space-y-3.5">
            {/* Requester Profile & Assigned Approver side by side on sm, stacked on lg */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              {/* Requester Profile */}
              <div className="rounded-lg border border-slate-200/90 p-3 bg-slate-50/40 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 pb-1 border-b border-slate-200/70">
                  <i className="fa-solid fa-user-tie text-indigo-600"></i> Requester Name
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-lg text-xs font-bold bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0">
                    {getInitials(effectiveItem.nominee || effectiveItem.assignedEmployee)}
                  </div>
                  <div className="min-w-0 flex-1 flex justify-between items-center">
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 truncate">
                        {effectiveItem.nominee || effectiveItem.assignedEmployee || "—"} - <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                          {effectiveItem.department || "—"}
                        </span>
                      </h3>
                      {effectiveItem.requesterDesignation && (
                        <p className="text-[10px] text-slate-500 truncate">
                          {effectiveItem.requesterDesignation}
                        </p>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 font-mono truncate mt-0.5">
                      {effectiveItem.nomineeEmail || effectiveItem.originalSubmitter || "—"}
                    </p>

                  </div>
                </div>

              </div>

              {/* Assigned Approver */}
              <div className="rounded-lg border border-slate-200/90 p-3 bg-slate-50/40 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5 pb-1 border-b border-slate-200/70">
                  <i className="fa-solid fa-user-check text-emerald-600"></i> Assigned Approver
                </div>
                <div className="flex items-start gap-2.5">
                  <div className="w-6 h-6 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                    {getInitials(effectiveItem.approverName)}
                  </div>
                  <div className="min-w-0 flex-1 flex justify-between items-center">
                    <div className="min-w-0">
                      <h3 className="text-xs font-bold text-slate-900 truncate">
                        {effectiveItem.approverName || "—"} - <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                          {effectiveItem.approverOrg || "—"}
                        </span> - <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                          Primary
                        </span>
                      </h3>
                      {effectiveItem.approverDesignation && (
                        <p className="text-[10px] text-slate-500 truncate">
                          {effectiveItem.approverDesignation}
                        </p>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-600 font-mono truncate mt-0.5">
                      {effectiveItem.approverEmail || "—"}
                    </p>
                  </div>

                </div>
                {/* {(effectiveItem.secondaryApproverName || effectiveItem.secondaryApproverEmail || effectiveItem.secondaryApproverOrg || effectiveItem.secondaryApproverDesignation) && (
                  <div className="flex items-start gap-2.5 pt-1.5 border-t border-slate-200/60">
                    <div className="w-6 h-6 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-700 flex items-center justify-center flex-shrink-0">
                      {getInitials(effectiveItem.secondaryApproverName)}
                    </div>
                    <div className="min-w-0 flex-1 flex justify-between items-center">
                      <div className="min-w-0">
                        <h3 className="text-xs font-bold text-slate-900 truncate">
                          {effectiveItem.secondaryApproverName || "—"} - <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-blue-50 text-blue-700 border border-blue-100">
                            {effectiveItem.secondaryApproverOrg || "—"}
                          </span> - <span className="inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-100">
                            Secondary
                          </span>
                        </h3>
                        {effectiveItem.secondaryApproverDesignation && (
                          <p className="text-[10px] text-slate-500 truncate">
                            {effectiveItem.secondaryApproverDesignation}
                          </p>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 font-mono truncate mt-0.5">
                        {effectiveItem.secondaryApproverEmail || "—"}
                      </p>
                    </div>
                  </div>
                )} */}
                <div className="text-[11px] pt-1.5 border-t border-slate-200/60">
                  <span className="text-slate-500 block">CC Notification Email</span>
                  <span className="font-mono text-slate-700 truncate block">
                    {effectiveItem.ccEmail || "—"}
                  </span>
                </div>
              </div>
            </div>

            {/* 6. Interactive Discussion & Comments Section (Positioned on Right Side above Activity History) */}
            <div className="rounded-xl border border-sky-200/80 p-4 sm:p-5 bg-sky-50/60 shadow-2xs flex flex-col min-h-[320px] max-h-[420px]">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-sky-200/70 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-sky-100 text-sky-700 flex items-center justify-center text-sm font-bold shadow-xs shrink-0">
                    <i className="fa-regular fa-comments"></i>
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                      <span>Comments</span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white text-sky-800 border border-sky-200">
                        {requestComments.length}
                      </span>
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Collaborative thread for stakeholders, approvers, and designated CC recipients
                    </p>
                  </div>
                </div>
              </div>

              {/* Comments List (Newest at bottom, Facebook social style with internal scrolling) */}
              <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 space-y-3.5 pt-2.5 pb-2 scroll-smooth">
                {requestComments.length === 0 ? (
                  <div className="py-3 text-center bg-white/80 rounded-xl border border-dashed border-sky-200">
                    <i className="fa-regular fa-comment-dots text-slate-300 text-2xl mb-1.5 block"></i>
                    <p className="text-xs font-semibold text-slate-600">No comments posted for Version V{currentSelectedVersion}</p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Share clarifications, notes, or contextual questions about this request.
                    </p>
                  </div>
                ) : (
                  // Filter top-level comments and render replies underneath
                  requestComments
                    .filter((c) => !c.parentId)
                    .map((comment) => {
                      const allThread = requestComments;
                      const replies = allThread.filter((r) => r.parentId === comment.id);

                      if (isApprovalDetailsRoute) {
                        return (
                          <div key={comment.id} className="space-y-2">
                            {renderApprovalCommentBubble(comment, false)}
                            {replies.length > 0 && (
                              <div className="space-y-2 pt-0.5">
                                {replies.map((reply) =>
                                  renderApprovalCommentBubble(reply, true)
                                )}
                              </div>
                            )}
                          </div>
                        );
                      }

                      const isAuthor = comment.authorEmail.toLowerCase() === currentUserEmail;
                      const canManage = isAuthor || comment.commentedBy === Number(storeUserId) || currentUserRole === "admin";
                      const isEditing = editingCommentId === comment.id;

                      return (
                        <div key={comment.id} className="space-y-2">
                          {/* Top-level comment bubble */}
                          <div className="flex items-start gap-2.5">
                            {/* Avatar */}
                            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                              {getInitials(comment.authorName)}
                            </div>

                            {/* Bubble and actions */}
                            <div className="flex-1 min-w-0">
                              <div className="inline-block max-w-full rounded-2xl bg-white border border-slate-200/80 px-3.5 py-2.5 text-xs text-slate-800 shadow-2xs transition">
                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                  <span className="font-bold text-slate-900 text-xs hover:underline cursor-pointer">
                                    {comment.authorName}
                                  </span>
                                  {comment.authorRole && (
                                    <span className={`text-[10px] font-semibold px-1.5 py-0.2 rounded uppercase tracking-wider ${comment.authorRole === "admin"
                                      ? "bg-blue-100 text-blue-800 border border-blue-200"
                                      : comment.authorRole === "approver"
                                        ? "bg-emerald-100 text-emerald-800 border border-emerald-200"
                                        : "bg-slate-200 text-slate-700"
                                      }`}>
                                      {comment.authorRole}
                                    </span>
                                  )}
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    {fmtDateTime(comment.createdAt)}
                                  </span>
                                  {comment.updatedAt && (
                                    <span className="text-[10px] text-slate-400 italic">(edited)</span>
                                  )}
                                </div>

                                {isEditing ? (
                                  <div className="mt-2 space-y-2">
                                    <textarea
                                      value={editCommentText}
                                      onChange={(e) => setEditCommentText(e.target.value)}
                                      rows={2}
                                      className="w-full text-xs p-2 rounded-lg border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                                      autoFocus
                                    />
                                    <div className="flex items-center gap-1.5 justify-end">
                                      <button
                                        type="button"
                                        onClick={() => setEditingCommentId(null)}
                                        className="px-2.5 py-1 rounded text-[11px] text-slate-500 hover:bg-slate-200 cursor-pointer"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleSaveEditComment(comment)}
                                        disabled={isSubmittingComment}
                                        className="px-3 py-1 rounded bg-emerald-600 text-white font-semibold text-[11px] hover:bg-blue-700 cursor-pointer shadow-xs"
                                      >
                                        Save
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="whitespace-pre-wrap leading-relaxed text-slate-800 break-words">
                                    {comment.text}
                                  </div>
                                )}
                              </div>

                              {/* Action links under bubble - Only permitted on active latest version */}
                              {!isEditing && isLatestVersion && (
                                <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-500 mt-1 ml-2">
                                  {commentPermission.allowed && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setReplyingTo(comment);
                                        setEditingCommentId(null);
                                      }}
                                      className="hover:text-blue-600 cursor-pointer"
                                    >
                                      Reply
                                    </button>
                                  )}
                                  {canManage && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingCommentId(comment.id);
                                        setEditCommentText(comment.text);
                                        setReplyingTo(null);
                                      }}
                                      className="hover:text-slate-800 cursor-pointer"
                                    >
                                      Edit
                                    </button>
                                  )}
                                </div>
                              )}

                              {/* Nested Replies */}
                              {replies.length > 0 && (
                                <div className="mt-2.5 ml-4 sm:ml-6 pl-3 border-l-2 border-sky-200 space-y-2">
                                  {replies.map((reply) => {
                                    const isReplyAuthor = reply.authorEmail.toLowerCase() === currentUserEmail;
                                    const canManageReply = isReplyAuthor || reply.commentedBy === Number(storeUserId) || currentUserRole === "admin";
                                    const isEditingReply = editingCommentId === reply.id;

                                    return (
                                      <div key={reply.id} className="flex items-start gap-2">
                                        <div className="w-6 h-6 rounded-full bg-gradient-to-tr from-slate-600 to-slate-800 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                                          {getInitials(reply.authorName)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                          <div className="inline-block max-w-full rounded-2xl bg-white border border-slate-200/80 px-3 py-2 text-xs text-slate-800 shadow-2xs transition">
                                            <div className="flex items-center gap-1.5 flex-wrap mb-0.5">
                                              <span className="font-bold text-slate-900 text-xs">
                                                {reply.authorName}
                                              </span>
                                              <span className="text-[9px] text-slate-400 font-mono">
                                                {fmtDateTime(reply.createdAt)}
                                              </span>
                                            </div>
                                            {isEditingReply ? (
                                              <div className="mt-1.5 space-y-1.5">
                                                <textarea
                                                  value={editCommentText}
                                                  onChange={(e) => setEditCommentText(e.target.value)}
                                                  rows={2}
                                                  className="w-full text-xs p-1.5 rounded border border-slate-300 bg-white"
                                                  autoFocus
                                                />
                                                <div className="flex items-center gap-1 justify-end">
                                                  <button
                                                    type="button"
                                                    onClick={() => setEditingCommentId(null)}
                                                    className="px-2 py-0.5 text-[10px] text-slate-500"
                                                  >
                                                    Cancel
                                                  </button>
                                                  <button
                                                    type="button"
                                                    onClick={() => handleSaveEditComment(reply)}
                                                    disabled={isSubmittingComment}
                                                    className="px-2.5 py-0.5 rounded bg-emerald-600 text-white font-semibold text-[10px]"
                                                  >
                                                    Save
                                                  </button>
                                                </div>
                                              </div>
                                            ) : (
                                              <div className="whitespace-pre-wrap leading-relaxed text-slate-800 break-words">
                                                {reply.text}
                                              </div>
                                            )}
                                          </div>

                                          {/* Reply action links - Only permitted on active latest version */}
                                          {!isEditingReply && canManageReply && isLatestVersion && (
                                            <div className="flex items-center gap-2.5 text-[10px] font-semibold text-slate-500 mt-0.5 ml-2">
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setEditingCommentId(reply.id);
                                                  setEditCommentText(reply.text);
                                                }}
                                                className="hover:text-slate-800 cursor-pointer"
                                              >
                                                Edit
                                              </button>
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              {/* Replying-to indicator pill */}
              {replyingTo && (
                <div className="shrink-0 flex items-center justify-between bg-white px-3 py-1.5 rounded-t-lg border-t border-x border-blue-200 text-xs text-blue-900">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <i className="fa-solid fa-reply text-blue-600 text-xs shrink-0"></i>
                    <span className="shrink-0">Replying to <b>{replyingTo.authorName}</b>:</span>
                    <span className="truncate text-blue-700 italic">"{replyingTo.text}"</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setReplyingTo(null)}
                    className="text-blue-600 hover:text-blue-900 cursor-pointer p-0.5 shrink-0"
                    title="Cancel reply"
                  >
                    <i className="fa-solid fa-xmark"></i>
                  </button>
                </div>
              )}

              {/* Disabled notification banner for CC users (or unauthorized) */}
              {!commentPermission.allowed && (
                <div className="shrink-0 p-3 rounded-lg bg-amber-50 border border-amber-200/90 text-amber-900 text-xs flex items-start gap-2.5 my-1">
                  <i className="fa-solid fa-lock text-amber-600 mt-0.5 shrink-0 text-sm"></i>
                  <div>
                    <span className="font-bold block">Commenting Locked:</span>
                    <span className="text-amber-800">{commentPermission.reason}</span>
                  </div>
                </div>
              )}

              {/* Comment Input Box (At bottom of comments section) */}
              <form
                onSubmit={handlePostComment}
                className={`shrink-0 flex items-start gap-2.5 pt-2.5 mt-auto border-t border-sky-200/70 ${replyingTo ? "bg-white/80 p-2.5 rounded-b-lg border-b border-x border-blue-200 -mt-0" : ""}`}
              >
                {/* Logged in user avatar */}
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-600 to-teal-600 text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-xs">
                  {getInitials(currentUserName)}
                </div>

                {/* Input field & Post Comment button */}
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="relative">
                    <textarea
                      id="request-comment-input"
                      rows={2}
                      value={commentText}
                      onChange={(e) => setCommentText(e.target.value)}
                      disabled={!commentPermission.allowed || isSubmittingComment}
                      placeholder={
                        commentPermission.allowed
                          ? replyingTo
                            ? `Write a reply to ${replyingTo.authorName}...`
                            : "Write a comment or collaborative note..."
                          : "Commenting is currently disabled for this request."
                      }
                      className={`w-full text-xs p-3 rounded-xl border bg-white focus:outline-none focus:ring-2 transition resize-none ${commentPermission.allowed
                        ? "border-slate-300 focus:border-blue-500 focus:ring-blue-500/20 text-slate-800"
                        : "border-slate-200 bg-slate-50/70 text-slate-400 cursor-not-allowed"
                        }`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          handlePostComment(e);
                        }
                      }}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[10px] text-slate-500 hidden sm:inline">
                      Press <b>Ctrl + Enter</b> to post
                    </span>
                    <button
                      type="submit"
                      disabled={!commentPermission.allowed || !commentText.trim() || isSubmittingComment}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-blue-700 text-white font-semibold text-xs transition shadow-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ml-auto"
                    >
                      <i className="fa-solid fa-paper-plane text-xs"></i>
                      <span>Post Comment</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>

            {/* Request Activity & Approval History (Collapsible Accordion) */}
            <div className="rounded-lg border border-slate-200/90 bg-slate-50/40 overflow-hidden">
              <button
                type="button"
                onClick={() => setIsActivityExpanded((prev) => !prev)}
                aria-expanded={isActivityExpanded}
                aria-controls="request-activity-accordion-panel"
                className={`w-full px-3 py-2.5 text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center justify-between gap-2 text-left hover:bg-slate-100/70 transition-colors cursor-pointer ${isActivityExpanded ? "border-b border-slate-200/70" : ""
                  }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <i className="fa-solid fa-timeline text-indigo-600 shrink-0"></i>
                  <span className="truncate">Request Activity &amp; Approval History</span>
                </span>
                {isActivityExpanded ? (
                  <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                )}
              </button>

              <div
                id="request-activity-accordion-panel"
                aria-hidden={!isActivityExpanded}
                className={`grid transition-[grid-template-rows,opacity] duration-300 ease-in-out ${isActivityExpanded
                  ? "grid-rows-[1fr] opacity-100 visible"
                  : "grid-rows-[0fr] opacity-0 invisible pointer-events-none"
                  }`}
              >
                <div className="overflow-hidden min-h-0">
                  <div className="p-3 pt-1.5 min-h-[260px] max-h-[340px] overflow-y-auto pr-1.5 scroll-smooth">
                    <ol className="relative border-l border-slate-200 ml-2.5 space-y-3 pt-1">
                      {isRequestLogLoading ? (
                        <li className="ml-3 text-xs text-slate-400">Loading request activity...</li>
                      ) : effectiveItem.timeline && effectiveItem.timeline.length > 0 ? (
                        effectiveItem.timeline.map((event: TimelineEvent, idx: number) => {
                          const evConfig = getStatusConfig(event.status || event.action || "");
                          return (
                            <li key={idx} className="ml-3 text-xs">
                              <div
                                className={`absolute -left-1.5 mt-1.5 h-2.5 w-2.5 rounded-full border border-white ${evConfig.dotClass}`}
                              ></div>
                              <div className="flex items-center justify-between flex-wrap gap-1">
                                <div className="flex items-center gap-1.5">
                                  <span className="font-bold text-slate-900 text-xs">{event.action}</span>
                                  {event.status && <StatusBadge status={event.status} size="xs" />}
                                </div>
                                <span className="text-[10px] text-slate-400 font-mono">{fmtDateTime(event.at)}</span>
                              </div>
                              <div className="text-[11px] text-slate-500">
                                by <span className="font-medium text-slate-700">{event.by}</span>
                              </div>
                              {event.note && (
                                <div className="text-xs text-slate-600 bg-white p-2 rounded mt-1 border border-slate-200/80 leading-relaxed whitespace-pre-wrap">
                                  {event.note}
                                </div>
                              )}
                              {event.attachments && event.attachments.length > 0 && (
                                <div className="mt-1.5 space-y-1">
                                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wide block">
                                    Action Attachments:
                                  </span>
                                  <div className="grid gap-1 sm:grid-cols-2">
                                    {event.attachments.map((file: SupportingDocument, aIdx: number) => {
                                      const fileKey = file.id || file.fileNameGUID || `timeline-file-${idx}-${aIdx}`;
                                      const isDownloading = Boolean(downloadingFileKeys[fileKey]);
                                      return (
                                        <div
                                          key={fileKey}
                                          className="flex items-center justify-between p-1.5 rounded bg-white border border-slate-200 text-xs shadow-2xs"
                                        >
                                          <div
                                            className="flex items-center gap-1.5 min-w-0 cursor-pointer group flex-1"
                                            onClick={() => !isDownloading && handleDownloadAttachment(file, aIdx)}
                                            title={`Click to download ${file.name}`}
                                          >
                                            <i className="fa-regular fa-file text-slate-500 shrink-0"></i>
                                            <div className="min-w-0 flex-1">
                                              <span className="truncate font-medium text-slate-800 block text-[11px] group-hover:text-blue-600 transition underline-offset-2 group-hover:underline">
                                                {file.name}
                                              </span>
                                              <span className="text-[9px] text-slate-400 font-mono">
                                                {((file.size || 0) / 1024).toFixed(1)} KB
                                              </span>
                                            </div>
                                          </div>
                                          <button
                                            type="button"
                                            disabled={isDownloading}
                                            onClick={() => handleDownloadAttachment(file, aIdx)}
                                            className="px-1.5 py-0.5 text-[10px] font-medium text-blue-600 hover:bg-blue-50 rounded border border-blue-200 cursor-pointer flex-shrink-0 ml-1.5 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1 transition"
                                            title={`Download ${file.name}`}
                                          >
                                            {isDownloading ? (
                                              <i className="fa-solid fa-circle-notch fa-spin"></i>
                                            ) : (
                                              <i className="fa-solid fa-download"></i>
                                            )}
                                          </button>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                            </li>
                          );
                        })
                      ) : (
                        <li className="ml-3 text-xs text-slate-400">No events recorded.</li>
                      )}
                    </ol>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* 5. Action Buttons Section (Bottom of Details Card) */}
        {(!isLatestVersion ||
          (!isCcUserRole &&
            ((isApproverRole && isPending) ||
              (isRequesterRole && (isPending || isUnderMod || isClarify))))) && (
            <div className="pt-3 mt-1 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/70 p-3.5 sm:p-4 rounded-xl border">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-700">
                <i className="fa-solid fa-clipboard-check text-emerald-600"></i>
                <span>
                  {!isLatestVersion
                    ? "Version Status"
                    : isApproverRole
                      ? "Approval Actions"
                      : "Request Actions"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                {!isLatestVersion ? (
                  // Actions are locked on historical versions
                  <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-slate-500 text-xs font-semibold">
                    <i className="fa-solid fa-lock text-[11px]"></i> Historical Version (Read-Only)
                  </div>
                ) : isApproverRole && isPending ? (
                  // Direct Approver Actions (NO OTP REQUIRED)
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setApproveRemarks("");
                        setApproveError("");
                        setApproveFiles([]);
                        setModalType("approve");
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition shadow-2xs cursor-pointer"
                    >
                      <i className="fa-solid fa-circle-check"></i> Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setClarifyText("");
                        setClarifyComments("");
                        setClarifyError("");
                        setClarifyFiles([]);
                        setModalType("clarify");
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 transition shadow-2xs cursor-pointer"
                    >
                      <i className="fa-solid fa-circle-question"></i> Seek Clarification
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReassignGroup("");
                        setReassignEmail("");
                        setReassignName("");
                        setReassignDeadline(minDeadlineISO());
                        setReassignReason("");
                        setReassignErrors({});
                        setReassignFiles([]);
                        setModalType("reassign");
                      }}
                      disabled={(req.reassignCount || 0) >= 3}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <i className="fa-solid fa-user-gear"></i> Re-assign ({req.reassignCount || 0}/3)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRejectReason("");
                        setRejectFiles([]);
                        setRejectError("");
                        setModalType("reject");
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition shadow-2xs cursor-pointer"
                    >
                      <i className="fa-solid fa-circle-xmark"></i> Reject
                    </button>
                  </>
                ) : isRequesterRole ? (
                  // Requester Actions
                  <>
                    {isPending && (
                      <>
                        <button
                          type="button"
                          onClick={() => setModalType("remind")}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition shadow-2xs cursor-pointer">
                          <i className="fa-regular fa-bell"></i> Remind Approver
                        </button>
                        <button
                          type="button"
                          onClick={handleStartModify}
                          disabled={!canModifyRequest}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                          <i className="fa-solid fa-pen-to-square"></i> Modify Request ({modificationCount ?? "—"}/3)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWithdrawReason("");
                            setWithdrawError("");
                            setModalType("withdraw");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition shadow-2xs cursor-pointer"
                        >
                          <i className="fa-solid fa-ban"></i> Withdraw Request
                        </button>
                      </>
                    )}

                    {(isUnderMod || isClarify) && (
                      <>
                        <button
                          type="button"
                          onClick={handleStartModify}
                          disabled={!canModifyRequest}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-blue-700 transition shadow-2xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          <i className="fa-solid fa-arrow-up-from-bracket"></i> Edit &amp; Resubmit (v
                          {(latestVersion || 1) + 1}) ({modificationCount ?? "—"}/3)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setWithdrawReason("");
                            setWithdrawError("");
                            setModalType("withdraw");
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 text-xs font-semibold hover:bg-rose-100 transition shadow-2xs cursor-pointer"
                        >
                          <i className="fa-solid fa-ban"></i> Withdraw Request
                        </button>
                      </>
                    )}
                  </>
                ) : null}
              </div>
            </div>
          )}
      </div>

      {/* =========================================================================
          MODALS & DIALOGS (Approve, Reject, Clarify, Reassign, Withdraw, Remind)
          Note: OTP Modal has been completely removed.
          ========================================================================= */}

      {/* Approve Modal */}
      {modalType === "approve" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <i className="fa-solid fa-circle-check text-emerald-600"></i> Approve
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleApproveSubmit} className="p-5 space-y-4 flex-1 overflow-y-auto flex flex-col">
              {/* <p className="text-xs text-slate-500 shrink-0">
                {req.title}
              </p> */}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Approval Comments
                </label>
                <textarea
                  value={approveRemarks}
                  onChange={(e) => {
                    setApproveRemarks(e.target.value);
                    setApproveError("");
                  }}
                  rows={4}
                  placeholder="Enter a Comments"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none"
                  required
                />
                {approveError && <p className="text-xs text-rose-600 mt-1">{approveError}</p>}
              </div>

              {/* Supporting Document Attachment */}
              <ActionAttachmentSection
                files={approveFiles}
                onChange={setApproveFiles}
                onUploadStateChange={setIsUploadingAttachment}
                disabled={isSubmittingApprove || isUploadingAttachment}
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isSubmittingApprove || isUploadingAttachment}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingApprove || isUploadingAttachment}
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingApprove ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i> Approving...
                    </>
                  ) : (
                    "Approve"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reject Modal */}
      {modalType === "reject" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <i className="fa-solid fa-circle-xmark text-rose-600"></i> Reject Request
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleRejectSubmit} className="p-5 space-y-4 flex-1 overflow-y-auto flex flex-col">
              {/* <p className="text-xs text-slate-500 shrink-0">
                {req.number || req.id} · {req.title} (Revision v{req.version || 1})
              </p> */}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Reason for Rejection <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    setRejectError("");
                  }}
                  rows={4}
                  placeholder="Enter a Comments"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 focus:border-rose-600 focus:ring-1 focus:ring-rose-600 outline-none"
                  required
                />
                {rejectError && <p className="text-xs text-rose-600 mt-1">{rejectError}</p>}
              </div>

              {/* Supporting Document Attachment */}
              <ActionAttachmentSection
                files={rejectFiles}
                onChange={setRejectFiles}
                onUploadStateChange={setIsUploadingAttachment}
                disabled={isSubmittingReject || isUploadingAttachment}
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isSubmittingReject || isUploadingAttachment}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReject || isUploadingAttachment}
                  className="px-5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingReject ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i> Rejecting...
                    </>
                  ) : (
                    "Confirm Rejection"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Seek Clarification Modal */}
      {modalType === "clarify" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <i className="fa-solid fa-circle-question text-amber-500"></i> Seek Clarification
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleClarifySubmit} className="p-5 space-y-4 flex-1 overflow-y-auto flex flex-col">
              {/* <p className="text-xs text-slate-500 shrink-0">
                The proposal will be routed back to <b>{req.nominee || "—"}</b> with status{" "}
                <b className="text-amber-700">CLARIFICATION REQUIRED</b>. Approver review pauses until resubmitted.
              </p> */}

              {/* <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Comments
                </label>
                <textarea
                  value={clarifyComments}
                  onChange={(e) => {
                    setClarifyComments(e.target.value);
                  }}
                  rows={3}
                  placeholder="Specify the missing vendor quotes, invoice details, or budget breakdowns..."
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none"
                />
              </div> */}

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Comments<span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={clarifyText}
                  onChange={(e) => {
                    setClarifyText(e.target.value);
                    setClarifyError("");
                  }}
                  rows={3}
                  placeholder="Enter specific clarification instructions for the requester..."
                  className="w-full text-xs bg-slate-50 border border-slate-300 rounded-lg p-2.5 text-slate-800 placeholder-slate-400 focus:bg-white focus:border-amber-500 focus:ring-1 focus:ring-amber-500 outline-none transition"
                  required
                />
                {clarifyError && <p className="text-xs text-rose-600 mt-1">{clarifyError}</p>}
              </div>

              {/* Supporting Document Attachment */}
              <ActionAttachmentSection
                files={clarifyFiles}
                onChange={setClarifyFiles}
                onUploadStateChange={setIsUploadingAttachment}
                disabled={isSubmittingClarify || isUploadingAttachment}
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isSubmittingClarify || isUploadingAttachment}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingClarify || isUploadingAttachment}
                  className="px-5 py-2 rounded-lg bg-amber-500 text-white text-xs font-semibold hover:bg-amber-600 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingClarify ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i> Submitting...
                    </>
                  ) : (
                    "Send"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Re-assign Modal */}
      {modalType === "reassign" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100 shrink-0">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <i className="fa-solid fa-user-gear text-indigo-600"></i> Re-assign to Other Approver (Max 2 Allowed)
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleReassignSubmit} className="p-5 space-y-3 flex-1 overflow-y-auto flex flex-col">
              {/* <p className="text-xs text-slate-500 shrink-0">
                Re-route approval responsibility to another executive. The request reference receives an audit
                revision suffix (Used: <b>{req.reassignCount || 0} of 3</b> delegations).
              </p> */}

              {reassignErrors.form && (
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 shrink-0">
                  {reassignErrors.form}
                </div>
              )}

              {/* Group */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Approver Group <span className="text-rose-500">*</span>
                </label>
                <select
                  value={reassignGroup}
                  onChange={(e) => handleReassignGroupChange(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 bg-white outline-none focus:border-indigo-600"
                  required
                >
                  <option value="">Select Group</option>
                  {reassignGroupsList.map((g) => (
                    <option key={g.TenantID} value={g.TenantName}>
                      {g.TenantName}
                    </option>
                  ))}
                </select>
                {reassignErrors.group && <p className="text-xs text-rose-600 mt-1">{reassignErrors.group}</p>}
              </div>

              {/* Approver Email */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  New Approver Official Email <span className="text-rose-500">*</span>
                </label>
                <select
                  value={reassignEmail}
                  onChange={(e) => handleReassignEmailChange(e.target.value)}
                  disabled={!reassignGroup}
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 bg-white outline-none focus:border-indigo-600 disabled:bg-slate-100 disabled:cursor-not-allowed"
                  required
                >
                  <option value="">{reassignGroup ? "Select Approver Email" : "Select Group First"}</option>
                  {filteredReassignUsers.map((a) => (
                    <option key={a.UserID} value={a.Email}>
                      {a.UserName} ({a.Email})
                    </option>
                  ))}
                </select>
                {reassignErrors.email && <p className="text-xs text-rose-600 mt-1">{reassignErrors.email}</p>}
              </div>

              {/* Full Name (readonly) */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  New Approver Full Name
                </label>
                <input
                  type="text"
                  value={reassignName}
                  readOnly
                  disabled
                  placeholder="Auto-populated based on email selection"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 bg-slate-100 text-slate-700 outline-none"
                />
                {reassignErrors.name && <p className="text-xs text-rose-600 mt-1">{reassignErrors.name}</p>}
              </div>

              {/* Revised Cutoff Date */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Revised Approval Cutoff Date <span className="text-rose-500">*</span>
                </label>
                <DatePicker
                  value={reassignDeadline}
                  minDate={cutoffCalendarBounds.minDate}
                  captionLayout="dropdown"
                  startMonth={cutoffCalendarBounds.startMonth}
                  endMonth={cutoffCalendarBounds.endMonth}
                  onChange={(d) => {
                    if (d) {
                      const selectedCutoff = parseDate(d);
                      const today = new Date();
                      today.setHours(0, 0, 0, 0);
                      if (!selectedCutoff || selectedCutoff < today) {
                        setReassignErrors((prev) => ({
                          ...prev,
                          deadline: "Revised approval cutoff date cannot be in the past.",
                        }));
                        return;
                      }
                    }
                    setReassignDeadline(d);
                    if (reassignErrors.deadline) {
                      setReassignErrors((prev) => ({ ...prev, deadline: "" }));
                    }
                  }}
                  placeholder="Select cutoff date"
                  className={reassignErrors.deadline ? "border-rose-400" : ""}
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  Select today or a future approval cutoff date.
                </p>
                {reassignErrors.deadline && (
                  <p className="text-xs text-rose-600 mt-1">{reassignErrors.deadline}</p>
                )}
              </div>

              {/* Reassignment Reason */}
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Reassignment Reason <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={reassignReason}
                  onChange={(e) => setReassignReason(e.target.value)}
                  rows={2.5}
                  placeholder="Enter a Comments"
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 outline-none focus:border-indigo-600"
                  required
                />
                {reassignErrors.reason && <p className="text-xs text-rose-600 mt-1">{reassignErrors.reason}</p>}
              </div>

              {/* Supporting Document Attachment */}
              <ActionAttachmentSection
                files={reassignFiles}
                onChange={setReassignFiles}
                onUploadStateChange={setIsUploadingAttachment}
                disabled={isSubmittingReassign || isUploadingAttachment}
              />

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  disabled={isSubmittingReassign || isUploadingAttachment}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReassign || isUploadingAttachment}
                  className="px-5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                >
                  {isSubmittingReassign ? (
                    <>
                      <i className="fa-solid fa-spinner fa-spin"></i> Reassigning...
                    </>
                  ) : (
                    "Confirm Reassignment"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Withdraw Modal */}
      {modalType === "withdraw" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <i className="fa-solid fa-ban text-rose-600"></i> Withdraw Approval Request?
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="p-5 space-y-4">
              <p className="text-xs text-slate-500 leading-relaxed">
                The request will be withdrawn and removed from active approval queues. All version records and
                attachments will be preserved in audit archives.
              </p>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1">
                  Reason for Withdrawal <span className="text-rose-500">*</span>
                </label>
                <textarea
                  value={withdrawReason}
                  onChange={(e) => {
                    setWithdrawReason(e.target.value);
                    setWithdrawError("");
                  }}
                  rows={3}
                  placeholder="State the operational reason for withdrawing this request..."
                  className="w-full text-xs border border-slate-300 rounded-lg p-2.5 focus:border-rose-600 focus:ring-1 focus:ring-rose-600 outline-none"
                  required
                />
                {withdrawError && <p className="text-xs text-rose-600 mt-1">{withdrawError}</p>}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition cursor-pointer"
                >
                  Confirm Withdrawal
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remind Modal */}
      {modalType === "remind" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
                <i className="fa-regular fa-bell text-blue-600"></i> Send Approver Reminder?
              </h3>
              <button
                onClick={() => setModalType(null)}
                className="text-slate-400 hover:text-slate-600 text-lg leading-none cursor-pointer"
              >
                &times;
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Dispatch an immediate deadline alert to                 <b>{req.approverName || "—"}</b> for request{" "}
                <span className="font-mono font-bold">{req.number || req.id}</span>?
              </p>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleRemindSubmit}
                  className="px-5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-blue-700 transition cursor-pointer"
                >
                  Send Notification
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Supporting Document Preview Modal */}
      <FilePreviewModal
        file={previewDoc}
        onClose={() => setPreviewDoc(null)}
      />
    </div>
  );
};

export default RequestDetailsPage;

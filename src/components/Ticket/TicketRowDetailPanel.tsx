import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, ChevronDown, History, Loader2, RefreshCw } from "lucide-react";
import { isCancel } from "axios";
import { CustomPanel } from "@/common/CustomPanel";
import {
  SurveyResponseDetailTabs,
  type SurveyResponseDetailTab,
} from "@/components/SurveyResponse/SurveyResponseDetailTabs";
import { Badge } from "@/components/ui/badge";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import {
  buildFallbackSurveyResponseFromTicket,
  getHistoryDotClass,
  getTicketStatusBadgeVariant,
  mapTicketHistoryApiRecord,
} from "@/lib/ticketHelpers";
import {
  mapSurveyQuestionDtos,
  mapSurveyResponseApiRecord,
} from "@/lib/surveyResponseHelpers";
import { formatToISO, parseDate, parseDayTimestamp } from "@/lib/utils";
import type {
  SurveyQuestionAnswer,
  SurveyResponseRecord,
} from "@/mocks/surveyResponse.mock";
import type {
  TicketHistoryEntry,
  TicketRecord,
  TicketTypeOption,
} from "@/mocks/ticket.mock";
import {
  fetchEditTicket,
  fetchSurveyResponseData,
  fetchSurveyResponseList,
  fetchTicketStatusHistory,
  fetchUserEmailById,
  savePatientTicket,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

export interface DropdownIdValueOption {
  id: string;
  name: string;
}

export interface TicketRowDetailPanelProps {
  ticket: TicketRecord | null;
  ticketType: TicketTypeOption;
  priorityOptions: DropdownIdValueOption[];
  statusOptions: DropdownIdValueOption[];
  tenantOptions: DropdownIdValueOption[];
  userOptions: DropdownIdValueOption[];
  onClose: () => void;
  onSaveTicket: () => void;
}

const toIsoDateForInput = (value?: string | null): string => {
  const parsed = parseDate(value ?? "");
  return parsed ? formatToISO(parsed) : "";
};

/**
 * Slide-over panel opened when clicking a row on the Ticket screen.
 * Provides top-level tabs between View Response and the Ticket edit view (`Ticket No-<id>`).
 */
export const TicketRowDetailPanel: React.FC<TicketRowDetailPanelProps> = ({
  ticket,
  ticketType,
  priorityOptions,
  statusOptions,
  tenantOptions,
  userOptions,
  onClose,
  onSaveTicket,
}) => {
  const authUserId = useAuthStore((state) => state.userId) ?? 1;
  const authTenantId = useAuthStore((state) => state.tenantId) ?? 1;

  const [activeHeaderTab, setActiveHeaderTab] = useState<
    "response" | "ticket" | "history"
  >("ticket");
  const [responseDetailTab, setResponseDetailTab] =
    useState<SurveyResponseDetailTab>("patient-details");

  const [isLoadingTicket, setIsLoadingTicket] = useState(false);
  const [ticketError, setTicketError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [historyEntries, setHistoryEntries] = useState<TicketHistoryEntry[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [hasLoadedHistory, setHasLoadedHistory] = useState(false);
  const historyAbortRef = useRef<AbortController | null>(null);

  const [uhid, setUhid] = useState("");
  const [billNo, setBillNo] = useState("");
  const [tenantId, setTenantId] = useState("1");
  const [tenantName, setTenantName] = useState("");
  const [categoryName, setCategoryName] = useState("");
  const [categoryId, setCategoryId] = useState<number>(0);
  const [assignedToId, setAssignedToId] = useState("");
  const [assignedName, setAssignedName] = useState("");
  const [email, setEmail] = useState("");
  const [priorityId, setPriorityId] = useState("9");
  const [statusId, setStatusId] = useState("1");
  const [initialDeadLine, setInitialDeadLine] = useState("");
  const [maxDeadLine, setMaxDeadLine] = useState("");
  const [deadLine, setDeadLine] = useState("");
  const [description, setDescription] = useState("");
  const [comments, setComments] = useState("");
  const [isDelayedFlag, setIsDelayedFlag] = useState(false);
  const [isInitiallyClosed, setIsInitiallyClosed] = useState(false);

  const [errors, setErrors] = useState<{
    assignedTo?: string;
    email?: string;
    deadLine?: string;
    description?: string;
  }>({});
  const [isCategoryExpanded, setIsCategoryExpanded] = useState(true);

  const [linkedResponse, setLinkedResponse] =
    useState<SurveyResponseRecord | null>(null);
  const [responseQuestions, setResponseQuestions] = useState<
    SurveyQuestionAnswer[] | undefined
  >(undefined);
  const [isLoadingQuestions, setIsLoadingQuestions] = useState(false);
  const [questionsError, setQuestionsError] = useState<string | null>(null);

  const loadResponseForTicket = useCallback(
    async (targetTicket: TicketRecord, signal?: AbortSignal) => {
      setLinkedResponse(buildFallbackSurveyResponseFromTicket(targetTicket));
      setResponseQuestions(undefined);
      setQuestionsError(null);

      const patientSurveyId = targetTicket.patientSurveyId;
      if (!patientSurveyId || patientSurveyId <= 0) {
        setResponseQuestions([]);
        return;
      }

      setIsLoadingQuestions(true);
      try {
        const [respRows, qaDtos] = await Promise.all([
          fetchSurveyResponseList(
            {
              tenantId: targetTicket.tenantId ?? authTenantId,
              patientTicketID: targetTicket.patientTicketId,
              pageNo: 1,
              recordCount: 1,
            },
            signal
          ).catch(() => []),
          fetchSurveyResponseData(patientSurveyId, signal),
        ]);

        if (signal?.aborted) return;

        if (respRows.length > 0) {
          setLinkedResponse(mapSurveyResponseApiRecord(respRows[0], 0, 1, 1));
        }
        setResponseQuestions(mapSurveyQuestionDtos(qaDtos));
      } catch (error) {
        if (isCancel(error) || signal?.aborted) return;
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message
            : "Unable to load survey response questions.";
        setQuestionsError(msg);
      } finally {
        if (!signal?.aborted) {
          setIsLoadingQuestions(false);
        }
      }
    },
    [authTenantId]
  );

  const loadHistoryForTicket = useCallback(async (targetTicket: TicketRecord) => {
    const ticketIdNum = targetTicket.patientTicketId ?? Number(targetTicket.ticketNo);
    if (!Number.isInteger(ticketIdNum) || ticketIdNum <= 0) {
      setHistoryEntries([]);
      setHasLoadedHistory(true);
      return;
    }

    historyAbortRef.current?.abort();
    const controller = new AbortController();
    historyAbortRef.current = controller;

    setIsLoadingHistory(true);
    setHistoryError(null);

    try {
      const rows = await fetchTicketStatusHistory(
        { patientTicketID: ticketIdNum, pageNo: 1, recordCount: 50 },
        controller.signal
      );
      if (controller.signal.aborted) return;
      setHistoryEntries(rows.map(mapTicketHistoryApiRecord));
      setHasLoadedHistory(true);
    } catch (error) {
      if (isCancel(error) || controller.signal.aborted) return;
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Unable to load ticket history.";
      setHistoryError(msg);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingHistory(false);
      }
    }
  }, []);

  const loadTicketEditDetails = useCallback(
    async (targetTicket: TicketRecord, signal?: AbortSignal) => {
      const ticketIdNum = targetTicket.patientTicketId ?? Number(targetTicket.ticketNo);
      if (!Number.isInteger(ticketIdNum) || ticketIdNum <= 0) return;

      setIsLoadingTicket(true);
      setTicketError(null);

      try {
        const dto = await fetchEditTicket(
          {
            patientTicketID: ticketIdNum,
            userId: authUserId,
            updatedBy: authUserId,
            ticketType: ticketType === "My Tickets" ? 1 : 2,
          },
          signal
        );
        if (signal?.aborted || !dto) return;

        const resolvedTenantId =
          dto.TenantID != null && dto.TenantID > 0
            ? String(dto.TenantID)
            : String(targetTicket.tenantId ?? authTenantId);
        const matchedTenant = tenantOptions.find(
          (t) => t.id === resolvedTenantId
        );

        const resolvedUhid =
          dto.UHID != null && Number(dto.UHID) > 0
            ? String(dto.UHID)
            : targetTicket.uhidNo;
        const resolvedBillNo = dto.BillNo ? String(dto.BillNo) : targetTicket.billNo;
        const resolvedCategoryName = dto.TicketCategory || targetTicket.ticketCategory;
        const resolvedEmail = dto.Email ? String(dto.Email).trim() : "";

        setUhid(resolvedUhid);
        setBillNo(resolvedBillNo);
        setTenantId(resolvedTenantId);
        setTenantName(matchedTenant?.name || `Tenant ${resolvedTenantId}`);
        setCategoryId(dto.TicketCategoryID ?? targetTicket.ticketCategoryId ?? 0);
        setCategoryName(resolvedCategoryName);
        setAssignedToId(
          dto.AssignedTo != null
            ? String(dto.AssignedTo)
            : String(targetTicket.assignedToId ?? "")
        );
        setAssignedName(dto.AssignedName || targetTicket.assignedTo);
        setEmail(resolvedEmail);
        setPriorityId(
          dto.PriorityID != null
            ? String(dto.PriorityID)
            : String(targetTicket.priorityId ?? "9")
        );
        const nextStatusId =
          dto.StatusID != null
            ? String(dto.StatusID)
            : String(targetTicket.statusId ?? "1");
        setStatusId(nextStatusId);
        setIsInitiallyClosed(nextStatusId === "5");
        setInitialDeadLine(
          dto.AssignedDeadline || dto.Deadline || targetTicket.deadLine
        );
        setMaxDeadLine(dto.MaxDeadline ? String(dto.MaxDeadline) : "");
        setDeadLine(
          toIsoDateForInput(dto.Deadline || dto.AssignedDeadline || targetTicket.deadLine)
        );
        setDescription(dto.TicketDesc || targetTicket.response || "");
        setComments(dto.Comments ? String(dto.Comments) : "");
        setIsDelayedFlag(dto.IsDelayed === 1 || dto.IsDelayed === true);

        const dtoSurveyId =
          dto.PatientSurveyID != null && Number(dto.PatientSurveyID) > 0
            ? Number(dto.PatientSurveyID)
            : undefined;
        const dtoInviteId =
          dto.PatientInviteID != null && Number(dto.PatientInviteID) > 0
            ? Number(dto.PatientInviteID)
            : targetTicket.patientInviteId;

        // When opened from Inbox, PatientSurveyID arrives from EditTicket response
        if (dtoSurveyId && dtoSurveyId !== targetTicket.patientSurveyId) {
          void loadResponseForTicket(
            {
              ...targetTicket,
              patientSurveyId: dtoSurveyId,
              patientInviteId: dtoInviteId,
              tenantId: Number(resolvedTenantId) || targetTicket.tenantId,
              uhidNo: resolvedUhid,
              billNo: resolvedBillNo,
              surveyName: dto.SurveyName || targetTicket.surveyName,
              patientName: dto.PatientName || targetTicket.patientName,
              phoneNumber: dto.PhoneNumber || dto.PhoneNo || targetTicket.phoneNumber,
              assigneeEmail: resolvedEmail || targetTicket.assigneeEmail,
              ticketCategory: resolvedCategoryName,
            },
            signal
          );
        }
      } catch (error) {
        if (isCancel(error) || signal?.aborted) return;
        const msg =
          error instanceof Error && error.message.trim()
            ? error.message
            : "Unable to load ticket details.";
        setTicketError(msg);
      } finally {
        if (!signal?.aborted) {
          setIsLoadingTicket(false);
        }
      }
    },
    [authUserId, authTenantId, ticketType, tenantOptions, loadResponseForTicket]
  );

  useEffect(() => {
    if (!ticket) return;

    setActiveHeaderTab("ticket");
    setResponseDetailTab("patient-details");
    setIsCategoryExpanded(true);
    setUhid(ticket.uhidNo);
    setBillNo(ticket.billNo);
    const initialTenantId = String(ticket.tenantId ?? authTenantId);
    setTenantId(initialTenantId);
    setTenantName(
      tenantOptions.find((t) => t.id === initialTenantId)?.name ?? ""
    );
    setCategoryId(ticket.ticketCategoryId ?? 0);
    setCategoryName(ticket.ticketCategory);
    setAssignedToId(ticket.assignedToId != null ? String(ticket.assignedToId) : "");
    setAssignedName(ticket.assignedTo);
    setEmail(ticket.assigneeEmail || "");
    setPriorityId(ticket.priorityId != null ? String(ticket.priorityId) : "9");
    const initStatusId =
      ticket.statusId != null ? String(ticket.statusId) : "1";
    setStatusId(initStatusId);
    setIsInitiallyClosed(initStatusId === "5");
    setInitialDeadLine(ticket.deadLine);
    setMaxDeadLine(ticket.maxDeadline || "");
    setDeadLine(toIsoDateForInput(ticket.deadLine));
    setDescription(ticket.response === "-" ? "" : ticket.response);
    setComments(ticket.comments || "");
    setIsDelayedFlag(Boolean(ticket.isDelayed));
    setErrors({});
    setHistoryEntries([]);
    setHistoryError(null);
    setHasLoadedHistory(false);

    const controller = new AbortController();
    void loadTicketEditDetails(ticket, controller.signal);
    void loadResponseForTicket(ticket, controller.signal);

    return () => {
      controller.abort();
      historyAbortRef.current?.abort();
    };
  }, [ticket, authTenantId, tenantOptions, loadTicketEditDetails, loadResponseForTicket]);

  const isDelayed = useMemo(() => {
    if (isDelayedFlag) return true;
    if (statusId === "5") return false;
    const deadlineTs = parseDayTimestamp(initialDeadLine || deadLine);
    const now = new Date();
    const todayTs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    return deadlineTs !== null && deadlineTs < todayTs;
  }, [isDelayedFlag, statusId, initialDeadLine, deadLine]);

  // Assigned To is editable only when status is Re-Assign (ID = 8)
  const isReAssignStatus = statusId === "8";

  const handleAssigneeChange = async (nextUserId: string) => {
    setAssignedToId(nextUserId);
    const selectedUser = userOptions.find((u) => u.id === nextUserId);
    if (selectedUser) {
      setAssignedName(selectedUser.name);
    }
    if (errors.assignedTo) {
      setErrors((prev) => ({ ...prev, assignedTo: undefined }));
    }

    const numericId = Number(nextUserId);
    if (!Number.isInteger(numericId) || numericId <= 0) {
      return;
    }

    try {
      const resolvedEmail = await fetchUserEmailById(numericId);
      if (resolvedEmail) {
        setEmail(resolvedEmail);
      }
    } catch (error) {
      console.warn("Unable to load assignee email:", error);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ticket || isSubmitting || isInitiallyClosed) return;

    const nextErrors: {
      assignedTo?: string;
      email?: string;
      deadLine?: string;
      description?: string;
    } = {};

    if (!assignedToId.trim() || Number(assignedToId) <= 0) {
      nextErrors.assignedTo = "Assigned To is required.";
    }
    const trimmedEmail = email.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      nextErrors.email = "Please enter a valid email address.";
    }
    if (!deadLine.trim()) {
      nextErrors.deadLine = "Deadline is required.";
    }
    if (!description.trim()) {
      nextErrors.description = "Ticket Description is required.";
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setIsCategoryExpanded(true);
      toast.error("Please check the highlighted ticket fields.");
      return;
    }

    const ticketIdNum = ticket.patientTicketId ?? Number(ticket.ticketNo);
    const parsedUhid = Number(uhid.trim());

    setIsSubmitting(true);
    try {
      const result = await savePatientTicket({
        PatientTicketID: ticketIdNum,
        PatientInviteID: ticket.patientInviteId ?? -1,
        PatientSurveyID: ticket.patientSurveyId,
        SurveyID: ticket.surveySparrowId,
        UHID: Number.isFinite(parsedUhid) && parsedUhid > 0 ? parsedUhid : null,
        BillNo: billNo.trim() || null,
        TenantID: Number(tenantId) || authTenantId,
        TicketCategoryID: categoryId,
        AssignedTo: Number(assignedToId),
        EmailID: trimmedEmail,
        PriorityID: Number(priorityId) || 9,
        DeadlineDate: toIsoDateForInput(deadLine) || deadLine,
        TicketDesc: description.trim(),
        Comments: comments.trim(),
        StatusID: Number(statusId) || 2,
        RecordType: 2,
        UpdatedBy: authUserId,
        AssignedBy: authUserId,
      });

      if (result === -2) {
        toast.error("Tickets can be reassigned a maximum of two times.");
        return;
      }
      if (result === -3) {
        toast.error("A ticket cannot be reassigned to the same user.");
        return;
      }
      if (result === -4) {
        toast.error(
          maxDeadLine
            ? `Deadline should not exceed ${maxDeadLine}.`
            : "Deadline exceeds the maximum allowed date."
        );
        return;
      }
      if (result === -5) {
        toast.error("A ticket cannot be reopened to the different user.");
        return;
      }
      if (result <= 0) {
        toast.error("Failed to update ticket. Please try again.");
        return;
      }

      toast.success(`Ticket ${ticket.ticketNo} updated successfully.`);
      onSaveTicket();
      onClose();
    } catch (error) {
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Error occurred while updating ticket.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <CustomPanel
      isOpen={Boolean(ticket)}
      onClose={onClose}
      title={ticket ? `Ticket No-${ticket.ticketNo}` : "Ticket Details"}
      width="740px"
      headerTitle={
        ticket ? (
          <div
            role="tablist"
            aria-label="Ticket Row Panel Tabs"
            className="flex items-center flex-wrap gap-3 sm:gap-4"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeHeaderTab === "response"}
              onClick={() => setActiveHeaderTab("response")}
              className={`pb-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
                activeHeaderTab === "response"
                  ? "border-[#08805e] text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              View Response
            </button>
            <span
              className="h-4 w-px bg-slate-300 shrink-0"
              aria-hidden="true"
            />
            <button
              type="button"
              role="tab"
              aria-selected={activeHeaderTab === "ticket"}
              onClick={() => setActiveHeaderTab("ticket")}
              className={`pb-1 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
                activeHeaderTab === "ticket"
                  ? "border-[#08805e] text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              Ticket No-{ticket.ticketNo}
            </button>
            <span
              className="h-4 w-px bg-slate-300 shrink-0"
              aria-hidden="true"
            />
            <button
              type="button"
              role="tab"
              aria-selected={activeHeaderTab === "history"}
              onClick={() => {
                setActiveHeaderTab("history");
                if (!hasLoadedHistory && !isLoadingHistory) {
                  void loadHistoryForTicket(ticket);
                }
              }}
              className={`pb-1 inline-flex items-center gap-1.5 text-sm font-semibold transition-colors border-b-2 cursor-pointer ${
                activeHeaderTab === "history"
                  ? "border-[#08805e] text-slate-900"
                  : "border-transparent text-slate-500 hover:text-slate-800"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              <span>Track</span>
            </button>
          </div>
        ) : null
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition cursor-pointer disabled:opacity-60"
          >
            Close
          </button>
          {activeHeaderTab === "ticket" && !isInitiallyClosed && (
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={isSubmitting || isLoadingTicket}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg bg-[#08805e] hover:bg-[#066a4e] transition cursor-pointer shadow-xs disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{isSubmitting ? "Submitting..." : "Submit"}</span>
            </button>
          )}
        </div>
      }
    >
      {ticket && activeHeaderTab === "response" && linkedResponse && (
        <SurveyResponseDetailTabs
          record={linkedResponse}
          activeTab={responseDetailTab}
          onTabChange={setResponseDetailTab}
          questions={responseQuestions}
          isLoadingQuestions={isLoadingQuestions}
          questionsError={questionsError}
          onRetryQuestions={() => void loadResponseForTicket(ticket)}
        />
      )}

      {ticket && activeHeaderTab === "history" && (
        <div className="space-y-4 text-xs animate-in fade-in-0 duration-200">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5" />
              <span>Ticket Status History</span>
            </h4>
            <button
              type="button"
              onClick={() => void loadHistoryForTicket(ticket)}
              disabled={isLoadingHistory}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3 w-3 ${isLoadingHistory ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>
          </div>

          {isLoadingHistory ? (
            <div className="flex items-center justify-center gap-2 py-8 text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-[#08805e]" />
              <span>Loading status history...</span>
            </div>
          ) : historyError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 flex items-center justify-between gap-2 text-rose-700">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{historyError}</span>
              </span>
              <button
                type="button"
                onClick={() => void loadHistoryForTicket(ticket)}
                className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            </div>
          ) : historyEntries.length === 0 ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-slate-500">
              No history entries found for this ticket.
            </div>
          ) : (
            <div className="relative pl-6 space-y-5 border-l-2 border-slate-200 ml-2">
              {historyEntries.map((entry) => (
                <div key={entry.id} className="relative">
                  <span
                    className={`absolute -left-[31px] top-1 w-3.5 h-3.5 rounded-full border-2 border-white shadow-2xs ${getHistoryDotClass(
                      entry.tone
                    )}`}
                  />
                  <div className="rounded-lg border border-slate-200/80 bg-white p-3 space-y-1.5 shadow-2xs">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-semibold text-slate-900">
                        {entry.title}
                      </span>
                      <Badge
                        variant={getTicketStatusBadgeVariant(entry.statusAfter)}
                      >
                        {entry.statusAfter}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {entry.description}
                    </p>
                    <p className="text-[11px] text-slate-400 font-medium">
                      By {entry.actor} &bull; {entry.timestamp}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {ticket && activeHeaderTab === "ticket" && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 text-xs animate-in fade-in-0 duration-200"
        >
          {isLoadingTicket && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#08805e]" />
              <span>Loading latest ticket details...</span>
            </div>
          )}

          {ticketError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs text-rose-700 flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{ticketError}</span>
              </span>
              <button
                type="button"
                onClick={() => void loadTicketEditDetails(ticket)}
                className="inline-flex items-center gap-1 rounded border border-rose-300 bg-white px-2 py-0.5 text-[11px] font-semibold hover:bg-rose-100 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
                <span>Retry</span>
              </button>
            </div>
          )}

          {/* Top Patient / Tenant Read-only Context */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="ticket-row-uhid"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                UHID :
              </label>
              <input
                id="ticket-row-uhid"
                type="text"
                value={uhid || "-"}
                readOnly
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-row-bill-no"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Bill No :
              </label>
              <input
                id="ticket-row-bill-no"
                type="text"
                value={billNo || "-"}
                readOnly
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-slate-50 text-slate-800 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ticket-row-tenant"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tenant:<span className="text-rose-500 ml-0.5">*</span>
              </label>
              <select
                id="ticket-row-tenant"
                value={tenantId}
                disabled
                aria-disabled="true"
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed"
              >
                <option value={tenantId}>
                  {tenantName || `Tenant ${tenantId}`}
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="ticket-row-category"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Ticket Category:<span className="text-rose-500 ml-0.5">*</span>
              </label>
              <select
                id="ticket-row-category"
                value={categoryName}
                disabled
                aria-disabled="true"
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 text-slate-600 cursor-not-allowed"
              >
                <option value={categoryName}>{categoryName}</option>
              </select>
            </div>
          </div>

          {/* Category Detail Accordion Card */}
          <section
            aria-label={categoryName}
            className="rounded-lg border border-slate-200 bg-white overflow-hidden shadow-2xs"
          >
            <button
              type="button"
              onClick={() => setIsCategoryExpanded((prev) => !prev)}
              aria-expanded={isCategoryExpanded}
              aria-controls="ticket-row-category-body"
              className="w-full flex items-center justify-between px-4 py-3 text-left bg-slate-50/70 hover:bg-slate-100/70 transition-colors cursor-pointer"
            >
              <span className="text-sm font-bold text-slate-800">
                {categoryName}
              </span>
              <ChevronDown
                className={`h-4 w-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                  isCategoryExpanded ? "rotate-180" : ""
                }`}
              />
            </button>

            {isCategoryExpanded && (
              <div
                id="ticket-row-category-body"
                className="p-4 border-t border-slate-200 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Assigned To */}
                  <div>
                    <label
                      htmlFor="ticket-row-assigned-to"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Assigned To:<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <select
                      id="ticket-row-assigned-to"
                      value={assignedToId}
                      disabled={!isReAssignStatus || isInitiallyClosed}
                      aria-disabled={!isReAssignStatus || isInitiallyClosed}
                      onChange={(e) => void handleAssigneeChange(e.target.value)}
                      className={`w-full text-xs py-2 px-3 rounded-lg border transition ${
                        !isReAssignStatus || isInitiallyClosed
                          ? "border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                          : "border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 cursor-pointer"
                      }`}
                    >
                      {!userOptions.some((u) => u.id === assignedToId) &&
                        assignedToId && (
                          <option value={assignedToId}>{assignedName}</option>
                        )}
                      {userOptions.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
                    {errors.assignedTo && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {errors.assignedTo}
                      </p>
                    )}
                  </div>

                  {/* Email */}
                  <div>
                    <label
                      htmlFor="ticket-row-email"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Email:
                    </label>
                    <input
                      id="ticket-row-email"
                      type="email"
                      value={email}
                      disabled={isInitiallyClosed}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) {
                          setErrors((prev) => ({ ...prev, email: undefined }));
                        }
                      }}
                      placeholder="Enter Email"
                      className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition disabled:bg-slate-100 disabled:text-slate-500 ${
                        errors.email
                          ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-slate-300 focus:border-[#08805e] focus:ring-[#08805e]/20"
                      }`}
                    />
                    {errors.email && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {errors.email}
                      </p>
                    )}
                  </div>

                  {/* Priority */}
                  <div>
                    <label
                      htmlFor="ticket-row-priority"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Priority :<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <select
                      id="ticket-row-priority"
                      value={priorityId}
                      disabled={isInitiallyClosed}
                      onChange={(e) => setPriorityId(e.target.value)}
                      className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition cursor-pointer disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      {priorityOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Status */}
                  <div>
                    <label
                      htmlFor="ticket-row-status"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Status:<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <select
                      id="ticket-row-status"
                      value={statusId}
                      disabled={isInitiallyClosed}
                      onChange={(e) => setStatusId(e.target.value)}
                      className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition cursor-pointer disabled:bg-slate-100 disabled:text-slate-500 disabled:cursor-not-allowed"
                    >
                      {statusOptions.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Deadline with Initial Deadline & [Delayed] indicator */}
                <div>
                  <label
                    htmlFor="ticket-row-deadline"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Deadline: <span className="text-rose-500 ml-0.5">*</span>{" "}
                    <span className="text-slate-600 font-normal">
                      [Initial Deadline: {initialDeadLine || ticket.deadLine}]
                    </span>
                    {isDelayed && (
                      <span className="text-rose-500 font-medium ml-1">
                        [Delayed]
                      </span>
                    )}
                  </label>
                  <DatePicker
                    id="ticket-row-deadline"
                    value={deadLine}
                    disabled={isInitiallyClosed}
                    maxDate={toIsoDateForInput(maxDeadLine) || undefined}
                    onChange={(val) => {
                      setDeadLine(val);
                      if (errors.deadLine) {
                        setErrors((prev) => ({ ...prev, deadLine: undefined }));
                      }
                    }}
                    placeholder="DD-MM-YYYY"
                    captionLayout="dropdown"
                    className={
                      errors.deadLine
                        ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                        : undefined
                    }
                  />
                  {errors.deadLine && (
                    <p className="text-[11px] text-rose-600 mt-1">
                      {errors.deadLine}
                    </p>
                  )}
                </div>

                {/* Ticket Description */}
                <div>
                  <label
                    htmlFor="ticket-row-description"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Ticket Description:<span className="text-rose-500 ml-0.5">*</span>
                  </label>
                  <textarea
                    id="ticket-row-description"
                    rows={3}
                    value={description}
                    disabled={isInitiallyClosed}
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (errors.description) {
                        setErrors((prev) => ({ ...prev, description: undefined }));
                      }
                    }}
                    placeholder="Enter ticket description..."
                    className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition resize-y disabled:bg-slate-100 disabled:text-slate-500 ${
                      errors.description
                        ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-slate-300 focus:border-[#08805e] focus:ring-[#08805e]/20"
                    }`}
                  />
                  {errors.description && (
                    <p className="text-[11px] text-rose-600 mt-1">
                      {errors.description}
                    </p>
                  )}
                </div>

                {/* Comments */}
                <div>
                  <label
                    htmlFor="ticket-row-comments"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Comments:
                  </label>
                  <textarea
                    id="ticket-row-comments"
                    rows={2}
                    value={comments}
                    disabled={isInitiallyClosed}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Enter update comments (optional)..."
                    className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition resize-y disabled:bg-slate-100 disabled:text-slate-500"
                  />
                </div>
              </div>
            )}
          </section>
        </form>
      )}
    </CustomPanel>
  );
};

export default TicketRowDetailPanel;

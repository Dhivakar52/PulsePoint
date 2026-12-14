import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import { CustomPanel } from "@/common/CustomPanel";
import {
  SurveyResponseDetailTabs,
  type SurveyResponseDetailTab,
} from "@/components/SurveyResponse/SurveyResponseDetailTabs";
import { DatePicker } from "@/components/ui/date-picker";
import { toast } from "@/components/ui/sonner";
import {
  getSurveyResponseForTicket,
  getTicketDetailMetadata,
} from "@/lib/ticketResponseHelpers";
import { formatDateDDMMYYYY, parseDayTimestamp } from "@/lib/utils";
import {
  TICKET_PRIORITY_OPTIONS,
  TICKET_WORKFLOW_STATUS_OPTIONS,
  type TicketPriority,
  type TicketRecord,
  type TicketStatus,
  type TicketWorkflowStatus,
} from "@/mocks/ticket.mock";

export interface TicketRowDetailPanelProps {
  ticket: TicketRecord | null;
  onClose: () => void;
  onSaveTicket: (updated: TicketRecord) => void;
}

const mapWorkflowToTicketStatus = (
  workflowStatus: TicketWorkflowStatus
): TicketStatus => {
  if (workflowStatus === "Closed" || workflowStatus === "Completed") {
    return "Closed";
  }
  if (workflowStatus === "In Progress") {
    return "In Progress";
  }
  return "Open";
};

/**
 * Slide-over panel opened when clicking a row on the Ticket screen.
 * Provides top-level tabs between View Response and the Ticket edit view (`Ticket No-<id>`).
 */
export const TicketRowDetailPanel: React.FC<TicketRowDetailPanelProps> = ({
  ticket,
  onClose,
  onSaveTicket,
}) => {
  const [activeHeaderTab, setActiveHeaderTab] = useState<"response" | "ticket">(
    "ticket"
  );
  const [responseDetailTab, setResponseDetailTab] =
    useState<SurveyResponseDetailTab>("patient-details");

  const [email, setEmail] = useState(() =>
    ticket ? getTicketDetailMetadata(ticket).assigneeEmail : ""
  );
  const [priority, setPriority] = useState<TicketPriority>(
    () => ticket?.priority ?? "Medium"
  );
  const [workflowStatus, setWorkflowStatus] = useState<TicketWorkflowStatus>(
    () => ticket?.workflowStatus ?? "Assigned"
  );
  const [deadLine, setDeadLine] = useState(() => ticket?.deadLine ?? "");
  const [description, setDescription] = useState(() =>
    ticket
      ? ticket.response || getTicketDetailMetadata(ticket).description
      : ""
  );
  const [errors, setErrors] = useState<{
    email?: string;
    deadLine?: string;
    description?: string;
  }>({});
  const [isCategoryExpanded, setIsCategoryExpanded] = useState(true);

  useEffect(() => {
    if (!ticket) return;
    const meta = getTicketDetailMetadata(ticket);
    setActiveHeaderTab("ticket");
    setResponseDetailTab("patient-details");
    setIsCategoryExpanded(true);
    setEmail(meta.assigneeEmail);
    setPriority(ticket.priority);
    setWorkflowStatus(ticket.workflowStatus ?? "Assigned");
    setDeadLine(ticket.deadLine);
    setDescription(ticket.response || meta.description);
    setErrors({});
  }, [ticket]);

  const linkedSurveyResponse = useMemo(
    () => (ticket ? getSurveyResponseForTicket(ticket) : null),
    [ticket]
  );

  const isDelayed = useMemo(() => {
    if (!ticket) return false;
    if (workflowStatus === "Delayed") return true;
    if (ticket.status === "Closed") return false;
    const deadlineTs = parseDayTimestamp(ticket.deadLine);
    const now = new Date();
    const todayTs = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate()
    ).getTime();
    return deadlineTs !== null && deadlineTs < todayTs;
  }, [ticket, workflowStatus]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!ticket) return;

    const nextErrors: {
      email?: string;
      deadLine?: string;
      description?: string;
    } = {};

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

    const formattedDeadLine = formatDateDDMMYYYY(deadLine) || ticket.deadLine;
    const updatedRecord: TicketRecord = {
      ...ticket,
      priority,
      workflowStatus,
      status: mapWorkflowToTicketStatus(workflowStatus),
      deadLine: formattedDeadLine,
      response: description.trim(),
    };

    onSaveTicket(updatedRecord);
    toast.success(`Ticket ${ticket.ticketNo} updated successfully.`);
    onClose();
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
            className="flex items-center gap-4"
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
          </div>
        ) : null
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 transition cursor-pointer"
          >
            Close
          </button>
          {activeHeaderTab === "ticket" && (
            <button
              type="button"
              onClick={() => handleSubmit()}
              className="px-4 py-2 text-xs font-semibold text-white rounded-lg bg-[#08805e] hover:bg-[#066a4e] transition cursor-pointer shadow-xs"
            >
              Submit
            </button>
          )}
        </div>
      }
    >
      {ticket && activeHeaderTab === "response" && linkedSurveyResponse && (
        <SurveyResponseDetailTabs
          record={linkedSurveyResponse}
          activeTab={responseDetailTab}
          onTabChange={setResponseDetailTab}
        />
      )}

      {ticket && activeHeaderTab === "ticket" && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="space-y-5 text-xs animate-in fade-in-0 duration-200"
        >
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
                value={ticket.uhidNo}
                readOnly
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none"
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
                value={ticket.billNo || "-"}
                readOnly
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none"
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
                value="SRM GH"
                disabled
                aria-disabled="true"
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
              >
                <option value="SRM GH">SRM GH</option>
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
                value={ticket.ticketCategory}
                disabled
                aria-disabled="true"
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
              >
                <option value={ticket.ticketCategory}>
                  {ticket.ticketCategory}
                </option>
              </select>
            </div>
          </div>

          {/* Category Detail Accordion Card */}
          <section
            aria-label={ticket.ticketCategory}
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
                {ticket.ticketCategory}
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
                  {/* Assigned To (disabled) */}
                  <div>
                    <label
                      htmlFor="ticket-row-assigned-to"
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Assigned To:<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <select
                      id="ticket-row-assigned-to"
                      value={ticket.assignedTo}
                      disabled
                      aria-disabled="true"
                      className="w-full text-xs py-2 px-3 rounded-lg border border-slate-200 bg-slate-100 text-slate-500 cursor-not-allowed"
                    >
                      <option value={ticket.assignedTo}>{ticket.assignedTo}</option>
                    </select>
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
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (errors.email) {
                          setErrors((prev) => ({ ...prev, email: undefined }));
                        }
                      }}
                      placeholder="Enter Email"
                      className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${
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
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as TicketPriority)}
                      className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition cursor-pointer"
                    >
                      {TICKET_PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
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
                      value={workflowStatus}
                      onChange={(e) =>
                        setWorkflowStatus(e.target.value as TicketWorkflowStatus)
                      }
                      className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition cursor-pointer"
                    >
                      {TICKET_WORKFLOW_STATUS_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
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
                      [Initial Deadline: {ticket.deadLine}]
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
                    onChange={(e) => {
                      setDescription(e.target.value);
                      if (errors.description) {
                        setErrors((prev) => ({ ...prev, description: undefined }));
                      }
                    }}
                    placeholder="Enter ticket description..."
                    className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition resize-y ${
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
              </div>
            )}
          </section>
        </form>
      )}
    </CustomPanel>
  );
};

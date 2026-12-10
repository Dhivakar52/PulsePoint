import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CustomPanel } from "@/common/CustomPanel";
import { DatePicker } from "@/components/ui/date-picker";
import {
  MultiSelect,
  SearchableSelect,
  type MultiSelectOption,
} from "@/components/ui/multi-select";
import { toast } from "@/components/ui/sonner";
import { MOCK_ENTITIES_DEPARTMENTS } from "@/mocks/adminMaster.mock";
import type { SurveyResponseRecord } from "@/mocks/surveyResponse.mock";
import {
  DEFAULT_TICKET_ASSIGNEES,
  DEFAULT_TICKET_PRIORITY,
  TICKET_CATEGORY_MASTER,
  TICKET_PRIORITY_OPTIONS,
  type TicketCategoryConfig,
  type TicketPriority,
} from "@/mocks/ticket.mock";
import { formatToISO, parseDate, parseDayTimestamp } from "@/lib/utils";
import { fetchTenants, fetchUsers, parseApiResponse } from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

export interface TenantOption {
  id: string;
  name: string;
}

export interface AssigneeOption {
  id: string;
  name: string;
  email?: string;
}

export interface CategoryTicketFormValues {
  assignedTo: string;
  email: string;
  priority: TicketPriority;
  deadLine: string;
  ticketDescription: string;
}

export interface CategoryTicketFieldErrors {
  assignedTo?: string;
  email?: string;
  priority?: string;
  deadLine?: string;
  ticketDescription?: string;
}

export interface TopLevelTicketErrors {
  uhid?: string;
  billNo?: string;
  tenantId?: string;
  selectedCategoryIds?: string;
}

export interface SubmittedCategoryTicketItem {
  categoryId: string;
  categoryName: string;
  assignedToId: string;
  assignedToName: string;
  email?: string;
  priority: TicketPriority;
  deadLine: string;
  ticketDescription: string;
}

export interface CreateTicketSubmitPayload {
  uhid: string;
  billNo: string;
  tenantId: string;
  tenantName: string;
  surveyResponseInviteId?: string;
  patientName?: string;
  surveyName?: string;
  selectedCategoryIds: string[];
  categories: SubmittedCategoryTicketItem[];
}

export interface CreateTicketPanelProps {
  isOpen: boolean;
  onClose: () => void;
  surveyResponse: SurveyResponseRecord | null;
  onSubmitted?: (payload: CreateTicketSubmitPayload) => void;
}

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getDefaultDeadlineISO = (daysAhead = 2): string => {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return formatToISO(date);
};

const createInitialCategoryForm = (
  defaultDeadline: string
): CategoryTicketFormValues => ({
  assignedTo: "",
  email: "",
  priority: DEFAULT_TICKET_PRIORITY,
  deadLine: defaultDeadline,
  ticketDescription: "",
});

const getFallbackTenants = (): TenantOption[] => {
  const baseTenants: TenantOption[] = [
    { id: "srm-president-office", name: "SRM President Office" },
    { id: "srm-gh", name: "SRM GH" },
    { id: "srm-global-hospital", name: "SRM Global Hospital" },
    { id: "srm-ap", name: "SRM AP" },
    { id: "slice-of-life", name: "Slice of Life" },
  ];
  const seen = new Set(baseTenants.map((t) => t.name.toLowerCase()));

  MOCK_ENTITIES_DEPARTMENTS.forEach((item) => {
    const name = item.entity.trim();
    if (name && !seen.has(name.toLowerCase())) {
      seen.add(name.toLowerCase());
      baseTenants.push({ id: item.id, name });
    }
  });

  return baseTenants;
};

const getFallbackAssignees = (): AssigneeOption[] =>
  DEFAULT_TICKET_ASSIGNEES.map((name) => ({
    id: name,
    name,
  }));

export const CreateTicketPanel: React.FC<CreateTicketPanelProps> = ({
  isOpen,
  onClose,
  surveyResponse,
  onSubmitted,
}) => {
  const authTenantId = useAuthStore((state) => state.tenantId);
  const authToken = useAuthStore((state) => state.authToken);
  const authUserId = useAuthStore((state) => state.userId);

  const [tenants, setTenants] = useState<TenantOption[]>(() =>
    getFallbackTenants()
  );
  const tenantsRef = useRef<TenantOption[]>(tenants);
  tenantsRef.current = tenants;
  const [assignees, setAssignees] = useState<AssigneeOption[]>(() =>
    getFallbackAssignees()
  );

  const [uhid, setUhid] = useState("");
  const [billNo, setBillNo] = useState("");
  const [tenantId, setTenantId] = useState("");
  const [selectedCategoryIds, setSelectedCategoryIds] = useState<string[]>([]);
  const [categoryForms, setCategoryForms] = useState<
    Record<string, CategoryTicketFormValues>
  >({});

  const [topErrors, setTopErrors] = useState<TopLevelTicketErrors>({});
  const [categoryErrors, setCategoryErrors] = useState<
    Record<string, CategoryTicketFieldErrors>
  >({});

  const fieldRefs = useRef<Record<string, HTMLElement | null>>({});
  const setFieldRef = useCallback(
    (key: string) => (el: HTMLElement | null) => {
      fieldRefs.current[key] = el;
    },
    []
  );

  const todayISO = useMemo(() => formatToISO(new Date()), []);
  const defaultDeadlineISO = useMemo(() => getDefaultDeadlineISO(2), []);
  const deadlineBounds = useMemo(() => {
    const todayDate = parseDate(todayISO) ?? new Date();
    return {
      minDate: todayISO,
      startMonth: new Date(todayDate.getFullYear(), todayDate.getMonth(), 1),
      endMonth: new Date(todayDate.getFullYear() + 10, 11, 1),
    };
  }, [todayISO]);

  const isBillNoRequired = Boolean(surveyResponse?.billNo?.trim());

  const resetFormState = useCallback(
    (response: SurveyResponseRecord | null, availableTenants: TenantOption[]) => {
      setUhid(response?.uhidNo?.trim() ?? "");
      setBillNo(response?.billNo?.trim() ?? "");

      const matchedAuthTenant =
        authTenantId != null
          ? availableTenants.find((t) => Number(t.id) === Number(authTenantId))
          : undefined;
      const defaultGhTenant = availableTenants.find(
        (t) => t.name.toLowerCase() === "srm gh"
      );
      setTenantId(
        matchedAuthTenant?.id ?? defaultGhTenant?.id ?? availableTenants[0]?.id ?? ""
      );

      setSelectedCategoryIds([]);
      setCategoryForms({});
      setTopErrors({});
      setCategoryErrors({});
    },
    [authTenantId]
  );

  // Initialize / reset form whenever panel opens or target response changes
  useEffect(() => {
    if (!isOpen) {
      setSelectedCategoryIds([]);
      setCategoryForms({});
      setTopErrors({});
      setCategoryErrors({});
      return;
    }

    resetFormState(surveyResponse, tenantsRef.current);
  }, [isOpen, surveyResponse, resetFormState]);

  // Load Tenant and User master data from existing services when using an active API session
  useEffect(() => {
    if (!isOpen) return;
    if (!authToken || authToken === "temp-dev-admin-token" || authUserId == null) {
      return;
    }
    let cancelled = false;

    const loadMasterData = async () => {
      const [tenantsRes, usersRes] = await Promise.allSettled([
        fetchTenants({ pageNo: 1, recordCount: 100 }),
        fetchUsers({ userActive: true, pageNo: 1, recordCount: 100 }),
      ]);
      if (cancelled) return;

      if (tenantsRes.status === "fulfilled") {
        const parsedTenants = parseApiResponse<Record<string, unknown>>(
          tenantsRes.value
        )
          .map((item) => {
            const idVal =
              item.TenantID ?? item.tenantID ?? item.tenantId ?? item.id ?? item.ID;
            const nameVal = String(
              item.TenantName ?? item.tenantName ?? item.name ?? item.Name ?? ""
            ).trim();
            return {
              id: idVal != null ? String(idVal) : "",
              name: nameVal,
            };
          })
          .filter((item) => item.id !== "" && item.name !== "");

        if (parsedTenants.length > 0) {
          setTenants(parsedTenants);
          setTenantId((prev) => {
            if (prev && parsedTenants.some((t) => t.id === prev)) return prev;
            const matchedAuth =
              authTenantId != null
                ? parsedTenants.find((t) => Number(t.id) === Number(authTenantId))
                : undefined;
            const defaultGh = parsedTenants.find(
              (t) => t.name.toLowerCase() === "srm gh"
            );
            return matchedAuth?.id ?? defaultGh?.id ?? parsedTenants[0].id;
          });
        }
      }

      if (usersRes.status === "fulfilled") {
        const parsedUsers = parseApiResponse<Record<string, unknown>>(usersRes.value)
          .map((item) => {
            const idVal = item.UserID ?? item.userID ?? item.userId ?? item.id;
            const fullName = `${String(item.FirstName ?? "").trim()} ${String(
              item.LastName ?? ""
            ).trim()}`.trim();
            const userName = String(
              item.UserName ?? item.userName ?? item.FullName ?? fullName ?? ""
            ).trim();
            const email = String(item.Email ?? item.email ?? "").trim();
            return {
              id: idVal != null ? String(idVal) : userName,
              name: userName,
              email,
            };
          })
          .filter((item) => item.id !== "" && item.name !== "");

        if (parsedUsers.length > 0) {
          setAssignees(parsedUsers);
        }
      }
    };

    void loadMasterData();
    return () => {
      cancelled = true;
    };
  }, [isOpen, authTenantId, authToken, authUserId]);

  const tenantOptions: MultiSelectOption[] = useMemo(
    () =>
      tenants.map((tenant) => ({
        value: tenant.id,
        label: tenant.name,
      })),
    [tenants]
  );

  const categoryOptions: MultiSelectOption[] = useMemo(
    () =>
      TICKET_CATEGORY_MASTER.map((cat) => ({
        value: cat.id,
        label: cat.name,
      })),
    []
  );

  // Preserve master configuration order regardless of selection order
  const selectedCategories: TicketCategoryConfig[] = useMemo(() => {
    const selectedSet = new Set(selectedCategoryIds);
    return TICKET_CATEGORY_MASTER.filter((cat) => selectedSet.has(cat.id));
  }, [selectedCategoryIds]);

  const handleCategoriesChange = (nextIds: string[]) => {
    const deduped = Array.from(new Set(nextIds));
    setSelectedCategoryIds(deduped);

    // Lazily initialize newly selected categories while preserving existing entries
    setCategoryForms((prev) => {
      const next = { ...prev };
      let changed = false;
      deduped.forEach((catId) => {
        if (!next[catId]) {
          next[catId] = createInitialCategoryForm(defaultDeadlineISO);
          changed = true;
        }
      });
      return changed ? next : prev;
    });

    // Clear stale validation errors for deselected categories & top-level category error
    const nextSet = new Set(deduped);
    setCategoryErrors((prev) => {
      const next: Record<string, CategoryTicketFieldErrors> = {};
      Object.entries(prev).forEach(([catId, err]) => {
        if (nextSet.has(catId)) {
          next[catId] = err;
        }
      });
      return next;
    });

    if (deduped.length > 0 && topErrors.selectedCategoryIds) {
      setTopErrors((prev) => ({ ...prev, selectedCategoryIds: undefined }));
    }
  };

  const getCategoryForm = (catId: string): CategoryTicketFormValues =>
    categoryForms[catId] ?? createInitialCategoryForm(defaultDeadlineISO);

  const updateCategoryField = <K extends keyof CategoryTicketFormValues>(
    catId: string,
    field: K,
    value: CategoryTicketFormValues[K]
  ) => {
    setCategoryForms((prev) => ({
      ...prev,
      [catId]: {
        ...(prev[catId] ?? createInitialCategoryForm(defaultDeadlineISO)),
        [field]: value,
      },
    }));

    setCategoryErrors((prev) => {
      if (!prev[catId]?.[field]) return prev;
      return {
        ...prev,
        [catId]: {
          ...prev[catId],
          [field]: undefined,
        },
      };
    });
  };

  const handleClosePanel = () => {
    resetFormState(surveyResponse, tenants);
    onClose();
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();

    const nextTopErrors: TopLevelTicketErrors = {};
    const nextCategoryErrors: Record<string, CategoryTicketFieldErrors> = {};
    let firstInvalidRefKey: string | null = null;

    const recordInvalid = (key: string) => {
      if (!firstInvalidRefKey) {
        firstInvalidRefKey = key;
      }
    };

    if (!uhid.trim()) {
      nextTopErrors.uhid = "UHID is required.";
      recordInvalid("uhid");
    }

    if (isBillNoRequired && !billNo.trim()) {
      nextTopErrors.billNo = "Bill No is required.";
      recordInvalid("billNo");
    }

    if (!tenantId.trim()) {
      nextTopErrors.tenantId = "Tenant is required.";
      recordInvalid("tenantId");
    }

    if (selectedCategories.length === 0) {
      nextTopErrors.selectedCategoryIds =
        "Please select at least one Ticket Category.";
      recordInvalid("selectedCategoryIds");
    }

    const todayTs = parseDayTimestamp(todayISO);

    selectedCategories.forEach((cat) => {
      const form = getCategoryForm(cat.id);
      const errs: CategoryTicketFieldErrors = {};

      if (!form.assignedTo.trim()) {
        errs.assignedTo = "Assigned To is required.";
        recordInvalid(`${cat.id}:assignedTo`);
      }

      if (cat.showEmail) {
        const trimmedEmail = form.email.trim();
        if (cat.emailRequired && !trimmedEmail) {
          errs.email = "Email is required.";
          recordInvalid(`${cat.id}:email`);
        } else if (trimmedEmail && !EMAIL_FORMAT_REGEX.test(trimmedEmail)) {
          errs.email = "Enter a valid email address.";
          recordInvalid(`${cat.id}:email`);
        }
      }

      if (!form.priority.trim()) {
        errs.priority = "Priority is required.";
        recordInvalid(`${cat.id}:priority`);
      }

      if (!form.deadLine.trim()) {
        errs.deadLine = "DeadLine is required.";
        recordInvalid(`${cat.id}:deadLine`);
      } else {
        const deadlineTs = parseDayTimestamp(form.deadLine);
        if (deadlineTs === null) {
          errs.deadLine = "Enter a valid date (DD-MM-YYYY).";
          recordInvalid(`${cat.id}:deadLine`);
        } else if (todayTs !== null && deadlineTs < todayTs) {
          errs.deadLine = "DeadLine cannot be in the past.";
          recordInvalid(`${cat.id}:deadLine`);
        }
      }

      if (!form.ticketDescription.trim()) {
        errs.ticketDescription = "Ticket Description is required.";
        recordInvalid(`${cat.id}:ticketDescription`);
      }

      if (Object.keys(errs).length > 0) {
        nextCategoryErrors[cat.id] = errs;
      }
    });

    setTopErrors(nextTopErrors);
    setCategoryErrors(nextCategoryErrors);

    if (firstInvalidRefKey) {
      const targetEl = fieldRefs.current[firstInvalidRefKey];
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: "smooth", block: "center" });
        if ("focus" in targetEl && typeof targetEl.focus === "function") {
          targetEl.focus({ preventScroll: true });
        }
      }
      toast.error("Please fill in all required fields before submitting.");
      return;
    }

    const selectedTenant = tenants.find((t) => t.id === tenantId);

    const payload: CreateTicketSubmitPayload = {
      uhid: uhid.trim(),
      billNo: billNo.trim(),
      tenantId,
      tenantName: selectedTenant?.name ?? tenantId,
      surveyResponseInviteId: surveyResponse?.inviteId,
      patientName: surveyResponse?.patientName,
      surveyName: surveyResponse?.surveyName,
      selectedCategoryIds: selectedCategories.map((c) => c.id),
      categories: selectedCategories.map((cat) => {
        const form = getCategoryForm(cat.id);
        const assignee = assignees.find((a) => a.id === form.assignedTo);
        return {
          categoryId: cat.id,
          categoryName: cat.name,
          assignedToId: form.assignedTo,
          assignedToName: assignee?.name ?? form.assignedTo,
          ...(cat.showEmail ? { email: form.email.trim() } : {}),
          priority: form.priority,
          deadLine: form.deadLine,
          ticketDescription: form.ticketDescription.trim(),
        };
      }),
    };

    onSubmitted?.(payload);
    toast.success(
      `Created ${payload.categories.length} ticket${payload.categories.length > 1 ? "s" : ""} for ${surveyResponse?.patientName || payload.uhid}.`
    );
    resetFormState(surveyResponse, tenants);
    onClose();
  };

  return (
    <CustomPanel
      isOpen={isOpen}
      onClose={handleClosePanel}
      title="Create Ticket"
      width="740px"
      headerClassName="bg-white border-b-2 border-[#047457] py-3.5 px-6"
      titleClassName="text-base font-semibold text-[#047457]"
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleClosePanel}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => handleSubmit()}
            className="px-4 py-2 text-xs font-semibold text-white rounded-md bg-[#047457] hover:bg-[#364fc7] transition cursor-pointer shadow-xs"
          >
            Submit
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-5 text-xs">
        {/* Top-Level Fields */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* UHID */}
          <div>
            <label
              htmlFor="create-ticket-uhid"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              UHID :
            </label>
            <input
              ref={setFieldRef("uhid")}
              id="create-ticket-uhid"
              type="text"
              value={uhid}
              onChange={(e) => {
                setUhid(e.target.value);
                if (topErrors.uhid) {
                  setTopErrors((prev) => ({ ...prev, uhid: undefined }));
                }
              }}
              placeholder="Enter UHID"
              className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${topErrors.uhid
                ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-300 focus:border-[#047457] focus:ring-[#047457]/20"
                }`}
            />
            {topErrors.uhid && (
              <p className="text-[11px] text-rose-600 mt-1">{topErrors.uhid}</p>
            )}
          </div>

          {/* Bill No */}
          <div>
            <label
              htmlFor="create-ticket-bill-no"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Bill No :{isBillNoRequired && <span className="text-rose-500 ml-0.5">*</span>}
            </label>
            <input
              ref={setFieldRef("billNo")}
              id="create-ticket-bill-no"
              type="text"
              value={billNo}
              onChange={(e) => {
                setBillNo(e.target.value);
                if (topErrors.billNo) {
                  setTopErrors((prev) => ({ ...prev, billNo: undefined }));
                }
              }}
              placeholder="Enter Bill No"
              className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${topErrors.billNo
                ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-slate-300 focus:border-[#047457] focus:ring-[#047457]/20"
                }`}
            />
            {topErrors.billNo && (
              <p className="text-[11px] text-rose-600 mt-1">{topErrors.billNo}</p>
            )}
          </div>

          {/* Tenant */}
          <div ref={setFieldRef("tenantId")}>
            <label
              htmlFor="create-ticket-tenant"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Tenant:<span className="text-rose-500 ml-0.5">*</span>
            </label>
            <SearchableSelect
              id="create-ticket-tenant"
              options={tenantOptions}
              value={tenantId}
              onChange={(nextVal) => {
                setTenantId(nextVal);
                if (topErrors.tenantId) {
                  setTopErrors((prev) => ({ ...prev, tenantId: undefined }));
                }
              }}
              placeholder="Select"
              searchPlaceholder="Search"
              emptyMessage="No matching tenants found."
              error={Boolean(topErrors.tenantId)}
            />
            {topErrors.tenantId && (
              <p className="text-[11px] text-rose-600 mt-1">{topErrors.tenantId}</p>
            )}
          </div>

          {/* Ticket Category (shadcn/ui Multi-select) */}
          <div ref={setFieldRef("selectedCategoryIds")}>
            <label
              htmlFor="create-ticket-category"
              className="block text-xs font-medium text-slate-700 mb-1.5"
            >
              Ticket Category:<span className="text-rose-500 ml-0.5">*</span>
            </label>
            <MultiSelect
              id="create-ticket-category"
              options={categoryOptions}
              value={selectedCategoryIds}
              onChange={handleCategoriesChange}
              placeholder="None selected"
              searchPlaceholder="Search"
              selectAllLabel="Select all"
              error={Boolean(topErrors.selectedCategoryIds)}
            />
            {topErrors.selectedCategoryIds && (
              <p className="text-[11px] text-rose-600 mt-1">
                {topErrors.selectedCategoryIds}
              </p>
            )}
          </div>
        </div>

        {/* Dynamic Category-wise Form Sections */}
        {selectedCategories.length > 0 && (
          <div className="space-y-4">
            {selectedCategories.map((category) => {
              const formValues = getCategoryForm(category.id);
              const errs = categoryErrors[category.id] || {};

              return (
                <section
                  key={category.id}
                  id={`ticket-category-section-${category.id}`}
                  aria-label={category.name}
                  className="rounded-lg border border-slate-200 bg-white p-4 space-y-3.5 shadow-2xs"
                >
                  <h4 className="text-sm font-semibold text-slate-800">
                    {category.name}
                  </h4>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Assigned To */}
                    <div className={!category.showEmail ? "sm:col-span-2" : undefined}>
                      <label
                        htmlFor={`ticket-${category.id}-assigned-to`}
                        className="block text-xs font-medium text-slate-700 mb-1.5"
                      >
                        Assigned To:<span className="text-rose-500 ml-0.5">*</span>
                      </label>
                      <select
                        ref={setFieldRef(`${category.id}:assignedTo`)}
                        id={`ticket-${category.id}-assigned-to`}
                        value={formValues.assignedTo}
                        onChange={(e) =>
                          updateCategoryField(category.id, "assignedTo", e.target.value)
                        }
                        className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 focus:outline-none focus:ring-2 transition ${errs.assignedTo
                          ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                          : "border-slate-300 focus:border-[#047457] focus:ring-[#047457]/20"
                          }`}
                      >
                        <option value="">Select</option>
                        {assignees.map((assignee) => (
                          <option key={assignee.id} value={assignee.id}>
                            {assignee.name}
                          </option>
                        ))}
                      </select>
                      {errs.assignedTo && (
                        <p className="text-[11px] text-rose-600 mt-1">
                          {errs.assignedTo}
                        </p>
                      )}
                    </div>

                    {/* Email (rendered only when configured for this category) */}
                    {category.showEmail && (
                      <div>
                        <label
                          htmlFor={`ticket-${category.id}-email`}
                          className="block text-xs font-medium text-slate-700 mb-1.5"
                        >
                          Email:
                          {category.emailRequired && (
                            <span className="text-rose-500 ml-0.5">*</span>
                          )}
                        </label>
                        <input
                          ref={setFieldRef(`${category.id}:email`)}
                          id={`ticket-${category.id}-email`}
                          type="email"
                          value={formValues.email}
                          onChange={(e) =>
                            updateCategoryField(category.id, "email", e.target.value)
                          }
                          placeholder="Enter Email"
                          className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition ${errs.email
                            ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                            : "border-slate-300 focus:border-[#047457] focus:ring-[#047457]/20"
                            }`}
                        />
                        {errs.email && (
                          <p className="text-[11px] text-rose-600 mt-1">
                            {errs.email}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Priority */}
                  <div>
                    <label
                      htmlFor={`ticket-${category.id}-priority`}
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Priority :<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <select
                      ref={setFieldRef(`${category.id}:priority`)}
                      id={`ticket-${category.id}-priority`}
                      value={formValues.priority}
                      onChange={(e) =>
                        updateCategoryField(
                          category.id,
                          "priority",
                          e.target.value as TicketPriority
                        )
                      }
                      className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 focus:outline-none focus:ring-2 transition ${errs.priority
                        ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-slate-300 focus:border-[#047457] focus:ring-[#047457]/20"
                        }`}
                    >
                      {TICKET_PRIORITY_OPTIONS.map((priority) => (
                        <option key={priority} value={priority}>
                          {priority}
                        </option>
                      ))}
                    </select>
                    {errs.priority && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {errs.priority}
                      </p>
                    )}
                  </div>

                  {/* DeadLine */}
                  <div ref={setFieldRef(`${category.id}:deadLine`)}>
                    <label
                      htmlFor={`ticket-${category.id}-deadline`}
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      DeadLine :<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <DatePicker
                      id={`ticket-${category.id}-deadline`}
                      value={formValues.deadLine}
                      onChange={(val) =>
                        updateCategoryField(category.id, "deadLine", val)
                      }
                      placeholder="DD-MM-YYYY"
                      minDate={deadlineBounds.minDate}
                      startMonth={deadlineBounds.startMonth}
                      endMonth={deadlineBounds.endMonth}
                      captionLayout="dropdown"
                      className={
                        errs.deadLine
                          ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                          : undefined
                      }
                    />
                    {errs.deadLine && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {errs.deadLine}
                      </p>
                    )}
                  </div>

                  {/* Ticket Description */}
                  <div>
                    <label
                      htmlFor={`ticket-${category.id}-description`}
                      className="block text-xs font-medium text-slate-700 mb-1.5"
                    >
                      Ticket Description:<span className="text-rose-500 ml-0.5">*</span>
                    </label>
                    <textarea
                      ref={setFieldRef(`${category.id}:ticketDescription`)}
                      id={`ticket-${category.id}-description`}
                      rows={3}
                      value={formValues.ticketDescription}
                      onChange={(e) =>
                        updateCategoryField(
                          category.id,
                          "ticketDescription",
                          e.target.value
                        )
                      }
                      placeholder="Enter ticket description..."
                      className={`w-full text-xs py-2 px-3 rounded-lg border bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 transition resize-y ${errs.ticketDescription
                        ? "border-rose-500 focus:border-rose-500 focus:ring-rose-500/20"
                        : "border-slate-300 focus:border-[#047457] focus:ring-[#047457]/20"
                        }`}
                    />
                    {errs.ticketDescription && (
                      <p className="text-[11px] text-rose-600 mt-1">
                        {errs.ticketDescription}
                      </p>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </form>
    </CustomPanel>
  );
};

export default CreateTicketPanel;

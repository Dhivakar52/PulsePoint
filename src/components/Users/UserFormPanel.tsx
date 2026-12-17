import React, { useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import { isCancel } from "axios";
import { CustomPanel } from "@/common/CustomPanel";
import { FieldLabel } from "@/components/FormPrimitives";
import { MultiSelect, type MultiSelectOption } from "@/components/ui/multi-select";
import { toast } from "@/components/ui/sonner";
import type { UserRecord, UserStatus } from "@/mocks/users.mock";
import {
  isValidEmailFormat,
  isValidPhoneNumber,
  sanitizePhoneDigits,
} from "@/pages/auth/Login/authHelpers";
import {
  encryptPulsePointPassword,
  fetchPulsePointUsers,
  fetchUserRoleMaster,
  savePulsePointUser,
  type PulsePointUserTicketCatDto,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";

export interface UserDropdownOption {
  id: string;
  name: string;
}

export interface UserFormValues {
  firstName: string;
  lastName: string;
  email: string;
  whatsappNo: string;
  phoneNo: string;
  tenantId: string;
  roleId: string;
  ticketCategoryIds: string[];
  password: string;
  confirmPassword: string;
  status: UserStatus;
}

export interface UserFormPanelProps {
  isOpen: boolean;
  editingUser: UserRecord | null;
  roleOptions: UserDropdownOption[];
  tenantOptions: UserDropdownOption[];
  defaultTenantId: number;
  onClose: () => void;
  onSaved: () => void;
}

type FormErrors = Partial<Record<keyof UserFormValues, string>>;

const buildInitialState = (
  editingUser: UserRecord | null,
  defaultTenantId: number
): UserFormValues => {
  if (!editingUser) {
    return {
      firstName: "",
      lastName: "",
      email: "",
      whatsappNo: "",
      phoneNo: "",
      tenantId: String(defaultTenantId || 1),
      roleId: "",
      ticketCategoryIds: [],
      password: "",
      confirmPassword: "",
      status: "Active",
    };
  }

  return {
    firstName: editingUser.firstName,
    lastName: editingUser.lastName,
    email: editingUser.email,
    whatsappNo: sanitizePhoneDigits(editingUser.whatsappNo || ""),
    phoneNo: sanitizePhoneDigits(editingUser.phoneNo || ""),
    tenantId: editingUser.tenantId ? String(editingUser.tenantId) : String(defaultTenantId || 1),
    roleId: editingUser.roleId ? String(editingUser.roleId) : "",
    ticketCategoryIds: editingUser.ticketCategoryIds ?? [],
    password: "",
    confirmPassword: "",
    status: editingUser.status,
  };
};

export const UserFormPanel: React.FC<UserFormPanelProps> = ({
  isOpen,
  editingUser,
  roleOptions,
  tenantOptions,
  defaultTenantId,
  onClose,
  onSaved,
}) => {
  const authUserId = useAuthStore((state) => state.userId) ?? 1;
  const isEditMode = Boolean(editingUser);

  const [form, setForm] = useState<UserFormValues>(() =>
    buildInitialState(editingUser, defaultTenantId)
  );
  const [previousCategoryIds, setPreviousCategoryIds] = useState<string[]>([]);
  const [sameAsWhatsapp, setSameAsWhatsapp] = useState(false);
  const [categoryOptions, setCategoryOptions] = useState<MultiSelectOption[]>([]);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);
  const [isLoadingCategories, setIsLoadingCategories] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [errors, setErrors] = useState<FormErrors>({});

  // Initialize form & fetch fresh user details on edit
  useEffect(() => {
    if (!isOpen) return;

    const initial = buildInitialState(editingUser, defaultTenantId);
    setForm(initial);
    setPreviousCategoryIds(editingUser?.ticketCategoryIds ?? []);
    setSameAsWhatsapp(
      Boolean(
        initial.whatsappNo &&
          initial.phoneNo &&
          initial.whatsappNo === initial.phoneNo
      )
    );
    setErrors({});

    if (!editingUser) return;

    const controller = new AbortController();
    setIsLoadingDetail(true);

    const loadUserDetail = async () => {
      try {
        const rows = await fetchPulsePointUsers(
          { userID: editingUser.userId, pageNo: 1, recordCount: 1 },
          controller.signal
        );
        if (controller.signal.aborted || rows.length === 0) return;

        const u = rows[0];
        const whatsapp = sanitizePhoneDigits(String(u.WhatsappNo ?? ""));
        const phone = sanitizePhoneDigits(String(u.PhoneNo ?? ""));
        const catIds = (u.UserTicketCat ?? [])
          .map((c) => String(c.TicketCatID))
          .filter(Boolean);

        setPreviousCategoryIds(catIds);
        setSameAsWhatsapp(Boolean(whatsapp && phone && whatsapp === phone));
        setForm({
          firstName: String(u.FIrstName ?? u.FirstName ?? editingUser.firstName).trim(),
          lastName: String(u.LastName ?? editingUser.lastName).trim(),
          email: String(u.Email ?? editingUser.email).trim(),
          whatsappNo: whatsapp,
          phoneNo: phone,
          tenantId:
            u.TenantID != null
              ? String(u.TenantID)
              : String(defaultTenantId || 1),
          roleId: u.RoleID != null ? String(u.RoleID) : "",
          ticketCategoryIds: catIds,
          password: "",
          confirmPassword: "",
          status:
            u.Active === true ||
            String(u.Status ?? "").toLowerCase() === "active"
              ? "Active"
              : "Inactive",
        });
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to fetch user details:", error);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingDetail(false);
        }
      }
    };

    void loadUserDetail();
    return () => controller.abort();
  }, [isOpen, editingUser, defaultTenantId]);

  // Load Ticket Categories whenever form.tenantId changes
  useEffect(() => {
    if (!isOpen) return;
    const effectiveTenant = Number(form.tenantId) || defaultTenantId || 1;
    const controller = new AbortController();
    setIsLoadingCategories(true);

    const loadCategories = async () => {
      try {
        const master = await fetchUserRoleMaster(
          { tenantId: effectiveTenant, recordType: 1, referenceId: 0 },
          controller.signal
        );
        if (controller.signal.aborted) return;

        const cats = (master.TicketCategory ?? [])
          .filter((item) => item.Id && item.Id !== "0" && item.Value)
          .map((item) => ({
            value: item.Id.trim(),
            label: item.Value.trim(),
          }));
        setCategoryOptions(cats);
      } catch (error) {
        if (isCancel(error) || controller.signal.aborted) return;
        console.error("Failed to load ticket categories:", error);
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingCategories(false);
        }
      }
    };

    void loadCategories();
    return () => controller.abort();
  }, [isOpen, form.tenantId, defaultTenantId]);

  const validCategoryOptions = useMemo(() => {
    if (categoryOptions.length > 0) return categoryOptions;
    return (editingUser?.ticketCategoryIds ?? []).map((id, idx) => ({
      value: id,
      label: editingUser?.ticketCategoryNames?.[idx] ?? id,
    }));
  }, [categoryOptions, editingUser]);

  const clearError = (field: keyof UserFormValues) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const validate = (): boolean => {
    const nextErrors: FormErrors = {};

    if (!form.firstName.trim()) {
      nextErrors.firstName = "First name is required.";
    }
    if (!form.email.trim()) {
      nextErrors.email = "Email is required.";
    } else if (!isValidEmailFormat(form.email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!form.roleId.trim()) {
      nextErrors.roleId = "Role is required.";
    }
    if (!isEditMode || form.whatsappNo.trim()) {
      if (!form.whatsappNo.trim()) {
        nextErrors.whatsappNo = "WhatsApp number is required.";
      } else if (!isValidPhoneNumber(form.whatsappNo)) {
        nextErrors.whatsappNo = "Enter a valid 10-digit WhatsApp number.";
      }
    }
    if (!isEditMode || form.phoneNo.trim()) {
      if (!form.phoneNo.trim()) {
        nextErrors.phoneNo = "SMS mobile number is required.";
      } else if (!isValidPhoneNumber(form.phoneNo)) {
        nextErrors.phoneNo = "Enter a valid 10-digit phone number.";
      }
    }

    if (!isEditMode) {
      if (!form.password) {
        nextErrors.password = "Password is required.";
      }
      if (!form.confirmPassword) {
        nextErrors.confirmPassword = "Confirm password is required.";
      } else if (form.password !== form.confirmPassword) {
        nextErrors.confirmPassword = "Passwords do not match.";
      }
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (isSaving || !validate()) return;

    setIsSaving(true);
    try {
      const prevSet = new Set(previousCategoryIds);
      const currSet = new Set(form.ticketCategoryIds);
      let userTicketCat: PulsePointUserTicketCatDto[] = [];

      if (!isEditMode) {
        userTicketCat = form.ticketCategoryIds.map((id) => ({
          TicketCatID: Number(id),
        }));
      } else {
        const added = form.ticketCategoryIds
          .filter((id) => !prevSet.has(id))
          .map((id) => ({
            TicketCatID: Number(id),
            UserID: editingUser!.userId,
            ActionType: 1,
          }));
        const removed = previousCategoryIds
          .filter((id) => !currSet.has(id))
          .map((id) => ({
            TicketCatID: Number(id),
            UserID: editingUser!.userId,
            ActionType: 2,
          }));
        userTicketCat = [...added, ...removed];
      }

      const hashedPassword = !isEditMode
        ? await encryptPulsePointPassword(form.password)
        : undefined;

      const result = await savePulsePointUser({
        ...(isEditMode ? { UserID: editingUser!.userId } : {}),
        FIrstName: form.firstName.trim(),
        LastName: form.lastName.trim(),
        Email: form.email.trim().toLowerCase(),
        WhatsappNo: form.whatsappNo.trim(),
        PhoneNo: form.phoneNo.trim(),
        TenantID: Number(form.tenantId) || defaultTenantId || 1,
        RoleID: Number(form.roleId),
        Active: isEditMode ? form.status === "Active" : true,
        RecordType: isEditMode ? 2 : 1,
        ...(isEditMode
          ? { UpdatedBy: authUserId }
          : {
              CreatedBy: authUserId,
              Password: form.password,
              HashedPassword: hashedPassword,
            }),
        UserTicketCat: userTicketCat,
      });

      if (result === -1) {
        toast.error("A user with this email or mobile number already exists.");
        return;
      }
      if (result <= 0) {
        toast.error("Unable to save user. Please check the details and try again.");
        return;
      }

      toast.success(
        isEditMode ? "User updated successfully." : "User added successfully."
      );
      onSaved();
      onClose();
    } catch (error) {
      const msg =
        error instanceof Error && error.message.trim()
          ? error.message
          : "Error occurred while saving user.";
      toast.error(msg);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <CustomPanel
      isOpen={isOpen}
      title={isEditMode ? "Edit User" : "Add User"}
      onClose={() => {
        if (!isSaving) onClose();
      }}
      onCancel={() => {
        if (!isSaving) onClose();
      }}
      onSave={() => void handleSubmit()}
      saveLabel={isEditMode ? "Update User" : "Save User"}
      cancelLabel="Cancel"
      isLoading={isSaving}
      disableEscapeClose={isSaving}
      width="500px"
    >
      <div className="space-y-4">
        {isLoadingDetail && (
          <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#08805e]" />
            <span>Loading user details...</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <FieldLabel htmlFor="user-form-first-name" required>
              First Name
            </FieldLabel>
            <input
              id="user-form-first-name"
              type="text"
              value={form.firstName}
              disabled={isSaving}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, firstName: e.target.value }));
                clearError("firstName");
              }}
              placeholder="Enter first name"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            />
            {errors.firstName && (
              <p className="text-[11px] text-red-600 mt-1">{errors.firstName}</p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="user-form-last-name">Last Name</FieldLabel>
            <input
              id="user-form-last-name"
              type="text"
              value={form.lastName}
              disabled={isSaving}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, lastName: e.target.value }));
                clearError("lastName");
              }}
              placeholder="Enter last name"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <FieldLabel htmlFor="user-form-email" required>
              Email
            </FieldLabel>
            <input
              id="user-form-email"
              type="email"
              value={form.email}
              disabled={isSaving}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, email: e.target.value }));
                clearError("email");
              }}
              placeholder="name@organization.com"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            />
            {errors.email && (
              <p className="text-[11px] text-red-600 mt-1">{errors.email}</p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="user-form-role" required>
              Role
            </FieldLabel>
            <select
              id="user-form-role"
              value={form.roleId}
              disabled={isSaving}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, roleId: e.target.value }));
                clearError("roleId");
              }}
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            >
              <option value="">Select Role</option>
              {roleOptions.map((role) => (
                <option key={role.id} value={role.id}>
                  {role.name}
                </option>
              ))}
            </select>
            {errors.roleId && (
              <p className="text-[11px] text-red-600 mt-1">{errors.roleId}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <FieldLabel htmlFor="user-form-tenant">Tenant</FieldLabel>
            <select
              id="user-form-tenant"
              value={form.tenantId}
              disabled={isSaving}
              onChange={(e) => {
                setForm((prev) => ({
                  ...prev,
                  tenantId: e.target.value,
                  ticketCategoryIds: [],
                }));
              }}
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            >
              <option value="">Select Tenant</option>
              {tenantOptions.map((tenant) => (
                <option key={tenant.id} value={tenant.id}>
                  {tenant.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <FieldLabel htmlFor="user-form-whatsapp" required={!isEditMode}>
              WhatsApp No
            </FieldLabel>
            <input
              id="user-form-whatsapp"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={form.whatsappNo}
              disabled={isSaving}
              onChange={(e) => {
                const digits = sanitizePhoneDigits(e.target.value);
                setForm((prev) => ({
                  ...prev,
                  whatsappNo: digits,
                  ...(sameAsWhatsapp ? { phoneNo: digits } : {}),
                }));
                clearError("whatsappNo");
                if (sameAsWhatsapp) clearError("phoneNo");
              }}
              placeholder="10-digit WhatsApp number"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            />
            {errors.whatsappNo && (
              <p className="text-[11px] text-red-600 mt-1">{errors.whatsappNo}</p>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <FieldLabel htmlFor="user-form-phone" required={!isEditMode} className="mb-0">
              SMS Mobile No
            </FieldLabel>
            <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sameAsWhatsapp}
                disabled={isSaving}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setSameAsWhatsapp(checked);
                  if (checked) {
                    setForm((prev) => ({ ...prev, phoneNo: prev.whatsappNo }));
                    clearError("phoneNo");
                  }
                }}
                className="h-3.5 w-3.5 rounded border-slate-300 accent-[#08805e]"
              />
              <span>Same as WhatsApp</span>
            </label>
          </div>
          <input
            id="user-form-phone"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            value={form.phoneNo}
            disabled={isSaving}
            onChange={(e) => {
              const digits = sanitizePhoneDigits(e.target.value);
              setSameAsWhatsapp(false);
              setForm((prev) => ({ ...prev, phoneNo: digits }));
              clearError("phoneNo");
            }}
            placeholder="10-digit mobile number"
            className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
          />
          {errors.phoneNo && (
            <p className="text-[11px] text-red-600 mt-1">{errors.phoneNo}</p>
          )}
        </div>

        <div>
          <FieldLabel htmlFor="user-form-categories">
            Department (Ticket Category)
          </FieldLabel>
          <MultiSelect
            id="user-form-categories"
            options={validCategoryOptions}
            value={form.ticketCategoryIds}
            onChange={(nextIds) =>
              setForm((prev) => ({ ...prev, ticketCategoryIds: nextIds }))
            }
            disabled={isSaving || isLoadingCategories}
            placeholder={
              isLoadingCategories
                ? "Loading categories..."
                : "Select ticket categories"
            }
            searchPlaceholder="Search categories"
            selectAllLabel="Select all"
            emptyMessage="No ticket categories available."
          />
        </div>

        {!isEditMode && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <FieldLabel htmlFor="user-form-password" required>
                Password
              </FieldLabel>
              <input
                id="user-form-password"
                type="password"
                value={form.password}
                disabled={isSaving}
                onChange={(e) => {
                  setForm((prev) => ({ ...prev, password: e.target.value }));
                  clearError("password");
                }}
                placeholder="Enter password"
                autoComplete="new-password"
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
              />
              {errors.password && (
                <p className="text-[11px] text-red-600 mt-1">{errors.password}</p>
              )}
            </div>

            <div>
              <FieldLabel htmlFor="user-form-confirm-password" required>
                Confirm Password
              </FieldLabel>
              <input
                id="user-form-confirm-password"
                type="password"
                value={form.confirmPassword}
                disabled={isSaving}
                onChange={(e) => {
                  setForm((prev) => ({
                    ...prev,
                    confirmPassword: e.target.value,
                  }));
                  clearError("confirmPassword");
                }}
                placeholder="Confirm password"
                autoComplete="new-password"
                className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
              />
              {errors.confirmPassword && (
                <p className="text-[11px] text-red-600 mt-1">
                  {errors.confirmPassword}
                </p>
              )}
            </div>
          </div>
        )}

        {isEditMode && (
          <div className="pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={form.status === "Active"}
                disabled={isSaving}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    status: e.target.checked ? "Active" : "Inactive",
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 accent-[#08805e] cursor-pointer"
              />
              <span>Active User</span>
            </label>
          </div>
        )}
      </div>
    </CustomPanel>
  );
};

export default UserFormPanel;

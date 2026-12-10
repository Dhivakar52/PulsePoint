import React, { useEffect, useState } from "react";
import { CustomPanel } from "@/common/CustomPanel";
import { FieldLabel } from "@/components/FormPrimitives";
import {
  USER_DEPARTMENT_OPTIONS,
  USER_ROLE_OPTIONS,
  type UserRecord,
  type UserStatus,
} from "@/mocks/users.mock";
import {
  isValidEmailFormat,
  isValidPhoneNumber,
  sanitizePhoneDigits,
} from "@/pages/auth/Login/authHelpers";

export interface UserFormValues {
  firstName: string;
  lastName: string;
  email: string;
  phoneNo: string;
  designation: string;
  department: string;
  role: string;
  status: UserStatus;
}

export interface UserFormPanelProps {
  isOpen: boolean;
  editingUser: UserRecord | null;
  onClose: () => void;
  onSaveUser: (values: UserFormValues) => void;
}

type FormErrors = Partial<Record<keyof UserFormValues, string>>;

const buildInitialState = (editingUser: UserRecord | null): UserFormValues => {
  if (!editingUser) {
    return {
      firstName: "",
      lastName: "",
      email: "",
      phoneNo: "",
      designation: "",
      department: USER_DEPARTMENT_OPTIONS[0] || "",
      role: USER_ROLE_OPTIONS[2] || "User",
      status: "Active",
    };
  }

  return {
    firstName: editingUser.firstName,
    lastName: editingUser.lastName,
    email: editingUser.email,
    phoneNo: sanitizePhoneDigits(editingUser.phoneNo),
    designation: editingUser.designation,
    department: editingUser.department,
    role: editingUser.role,
    status: editingUser.status,
  };
};

export const UserFormPanel: React.FC<UserFormPanelProps> = ({
  isOpen,
  editingUser,
  onClose,
  onSaveUser,
}) => {
  const isEditMode = Boolean(editingUser);

  const [form, setForm] = useState<UserFormValues>(() =>
    buildInitialState(editingUser)
  );
  const [errors, setErrors] = useState<FormErrors>({});

  useEffect(() => {
    if (isOpen) {
      setForm(buildInitialState(editingUser));
      setErrors({});
    }
  }, [isOpen, editingUser]);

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
    if (!form.lastName.trim()) {
      nextErrors.lastName = "Last name is required.";
    }
    if (!form.email.trim()) {
      nextErrors.email = "Email is required.";
    } else if (!isValidEmailFormat(form.email)) {
      nextErrors.email = "Enter a valid email address.";
    }
    if (!form.phoneNo.trim()) {
      nextErrors.phoneNo = "Phone number is required.";
    } else if (!isValidPhoneNumber(form.phoneNo)) {
      nextErrors.phoneNo = "Enter a valid 10-digit phone number.";
    }
    if (!form.designation.trim()) {
      nextErrors.designation = "Designation is required.";
    }
    if (!form.department.trim()) {
      nextErrors.department = "Department is required.";
    }
    if (!form.role.trim()) {
      nextErrors.role = "Role is required.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;

    onSaveUser({
      firstName: form.firstName.trim(),
      lastName: form.lastName.trim(),
      email: form.email.trim().toLowerCase(),
      phoneNo: form.phoneNo.trim(),
      designation: form.designation.trim(),
      department: form.department,
      role: form.role,
      status: form.status,
    });
    onClose();
  };

  return (
    <CustomPanel
      isOpen={isOpen}
      title={isEditMode ? "Edit User" : "Add User"}
      onClose={onClose}
      onCancel={onClose}
      onSave={handleSubmit}
      saveLabel={isEditMode ? "Update User" : "Save User"}
      cancelLabel="Cancel"
      width="460px"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <FieldLabel htmlFor="user-form-first-name" required>
              First Name
            </FieldLabel>
            <input
              id="user-form-first-name"
              type="text"
              value={form.firstName}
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
            <FieldLabel htmlFor="user-form-last-name" required>
              Last Name
            </FieldLabel>
            <input
              id="user-form-last-name"
              type="text"
              value={form.lastName}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, lastName: e.target.value }));
                clearError("lastName");
              }}
              placeholder="Enter last name"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            />
            {errors.lastName && (
              <p className="text-[11px] text-red-600 mt-1">{errors.lastName}</p>
            )}
          </div>
        </div>

        <div>
          <FieldLabel htmlFor="user-form-email" required>
            Email
          </FieldLabel>
          <input
            id="user-form-email"
            type="email"
            value={form.email}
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <FieldLabel htmlFor="user-form-phone" required>
              Phone No
            </FieldLabel>
            <input
              id="user-form-phone"
              type="tel"
              inputMode="numeric"
              maxLength={10}
              value={form.phoneNo}
              onChange={(e) => {
                setForm((prev) => ({
                  ...prev,
                  phoneNo: sanitizePhoneDigits(e.target.value),
                }));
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
            <FieldLabel htmlFor="user-form-designation" required>
              Designation
            </FieldLabel>
            <input
              id="user-form-designation"
              type="text"
              value={form.designation}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, designation: e.target.value }));
                clearError("designation");
              }}
              placeholder="Enter designation"
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            />
            {errors.designation && (
              <p className="text-[11px] text-red-600 mt-1">{errors.designation}</p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <FieldLabel htmlFor="user-form-department" required>
              Department
            </FieldLabel>
            <select
              id="user-form-department"
              value={form.department}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, department: e.target.value }));
                clearError("department");
              }}
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            >
              <option value="">Select Department</option>
              {USER_DEPARTMENT_OPTIONS.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
            {errors.department && (
              <p className="text-[11px] text-red-600 mt-1">{errors.department}</p>
            )}
          </div>

          <div>
            <FieldLabel htmlFor="user-form-role" required>
              Role
            </FieldLabel>
            <select
              id="user-form-role"
              value={form.role}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, role: e.target.value }));
                clearError("role");
              }}
              className="w-full text-xs py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 focus:outline-none focus:border-[#08805e] focus:ring-2 focus:ring-[#08805e]/20 transition"
            >
              <option value="">Select Role</option>
              {USER_ROLE_OPTIONS.map((role) => (
                <option key={role} value={role}>
                  {role}
                </option>
              ))}
            </select>
            {errors.role && (
              <p className="text-[11px] text-red-600 mt-1">{errors.role}</p>
            )}
          </div>
        </div>

        <div className="pt-1">
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={form.status === "Active"}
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
      </div>
    </CustomPanel>
  );
};

export default UserFormPanel;

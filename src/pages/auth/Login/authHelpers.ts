import { useCallback, useEffect, useState } from "react";
import type React from "react";
import { USER_ROLE_IDS } from "@/constants/requestActionConstants";
import {
  getDefaultRouteForSession,
  isRouteAllowedForSession,
} from "@/config/menu.config";
import {
  PULSEPOINT_ROLE_IDS,
  USER_ROLES,
  normalizeRole,
  type UserRole,
} from "@/dataTypes/roles";
import {
  isApiMutationFailure,
  type AuthUser,
  type LoginResponse,
  type PulsePointLoginDto,
  type PulsePointTokenResponse,
  type ValidateOtpResponse,
} from "@/services/servicesApi";
import type { AuthPayload } from "@/store/useAuthStore";

export const RESEND_OTP_COOLDOWN_SECONDS = 60;
export const PENDING_VERIFY_STORAGE_KEY = "easyapprove_pending_verify";
export const SIGNUP_DRAFT_STORAGE_KEY = "easyapprove_signup_draft";
export const LOGIN_OTP_STORAGE_KEY = "easyapprove_login_otp_state";

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_10_DIGIT_REGEX = /^\d{10}$/;
const OTP_CODE_REGEX = /^\d{4,6}$/;

const API_MESSAGE_KEYS = [
  "error_description",
  "ResultMsg",
  "resultMsg",
  "ForgotPassword",
  "forgotPassword",
  "message",
  "Message",
  "error",
  "Error",
  "detail",
  "title",
  "result",
  "Result",
  "data",
  "Data",
] as const;

const FAILURE_MESSAGE_REGEX =
  /not found|does not exist|invalid|expired|incorrect|failed|error|unable|inactive|disabled|blocked|locked|already exists|duplicate|denied|unauthorized/i;
const SUCCESS_MESSAGE_REGEX =
  /sent successfully|generated successfully|otp sent|successfully validated|password updated successfully|success/i;

export const isValidEmailFormat = (value: string): boolean =>
  EMAIL_FORMAT_REGEX.test(value.trim());

export const isValidPhoneNumber = (value: string): boolean =>
  PHONE_10_DIGIT_REGEX.test(value.trim());

export const sanitizePhoneDigits = (value: string): string =>
  value.replace(/\D/g, "").slice(0, 10);

export const sanitizeOtpDigits = (value: string): string =>
  value.replace(/\D/g, "").slice(0, 6);

export const validateOtpCode = (otp: string): string | null => {
  const trimmed = otp.trim();
  if (!trimmed) return "Enter the OTP sent to your email.";
  if (!OTP_CODE_REGEX.test(trimmed)) {
    return "Enter a valid 4 to 6-digit OTP.";
  }
  return null;
};

export interface PasswordStrengthChecks {
  minLength: boolean;
  hasUppercase: boolean;
  hasLowercase: boolean;
  hasNumber: boolean;
  hasSpecial: boolean;
}

export const getPasswordStrengthChecks = (
  password: string
): PasswordStrengthChecks => ({
  minLength: password.length >= 8,
  hasUppercase: /[A-Z]/.test(password),
  hasLowercase: /[a-z]/.test(password),
  hasNumber: /\d/.test(password),
  hasSpecial: /[^A-Za-z0-9]/.test(password),
});

export const validatePasswordStrength = (password: string): string | null => {
  if (!password) return "Enter a password.";
  const checks = getPasswordStrengthChecks(password);
  if (
    !checks.minLength ||
    !checks.hasUppercase ||
    !checks.hasLowercase ||
    !checks.hasNumber ||
    !checks.hasSpecial
  ) {
    return "Password must be at least 8 characters and include uppercase, lowercase, number, and special character.";
  }
  return null;
};

/**
 * Recursively extracts a human-readable message from API payloads or error bodies.
 */
export const extractApiMessage = (value: unknown, depth = 0): string => {
  if (depth > 5 || value === null || value === undefined) return "";
  if (typeof value === "string" || typeof value === "number") {
    return String(value).trim();
  }
  if (Array.isArray(value)) {
    return value.length > 0 ? extractApiMessage(value[0], depth + 1) : "";
  }
  if (typeof value !== "object") return "";

  const record = value as Record<string, unknown>;
  for (const key of API_MESSAGE_KEYS) {
    if (record[key] !== undefined && record[key] !== null) {
      const nested = extractApiMessage(record[key], depth + 1);
      if (nested) return nested;
    }
  }

  if (
    record.errors &&
    typeof record.errors === "object" &&
    !Array.isArray(record.errors)
  ) {
    const firstErrorGroup = Object.values(
      record.errors as Record<string, unknown>
    )[0];
    const nested = extractApiMessage(firstErrorGroup, depth + 1);
    if (nested) return nested;
  }

  return "";
};

export const extractApiErrorMessage = (
  error: unknown,
  fallback: string
): string => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const responseData = (error as { response?: { data?: unknown } }).response
      ?.data;
    const responseMessage = extractApiMessage(responseData);
    if (responseMessage) return responseMessage;
  }

  if (error instanceof Error && error.message.trim()) {
    return error.message.trim();
  }

  return fallback;
};

const hasExplicitFailureFlag = (value: unknown): boolean => {
  if (value === false || value === 0 || value === -1) return true;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "0" || trimmed === "-1" || trimmed.toLowerCase() === "false") {
      return true;
    }
  }
  if (Array.isArray(value)) {
    return value.length > 0 && hasExplicitFailureFlag(value[0]);
  }
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    if (record.success === false || record.Success === false) return true;
    if (isApiMutationFailure(record)) return true;
  }
  return false;
};

export const evaluateGenerateOtpResponse = (
  response: unknown
): { ok: boolean; message: string } => {
  const message = extractApiMessage(response);
  if (hasExplicitFailureFlag(response)) {
    return {
      ok: false,
      message: message || "Unable to send OTP. Please verify your email.",
    };
  }
  if (
    message &&
    FAILURE_MESSAGE_REGEX.test(message) &&
    !SUCCESS_MESSAGE_REGEX.test(message)
  ) {
    return { ok: false, message };
  }
  return {
    ok: true,
    message:
      message && !/^-?\d+$/.test(message)
        ? message
        : "OTP sent successfully.",
  };
};

export const evaluateValidateOtpResponse = (
  response: unknown
): { ok: boolean; message: string } => {
  const message = extractApiMessage(response);
  if (hasExplicitFailureFlag(response)) {
    return {
      ok: false,
      message: message || "Invalid or expired OTP.",
    };
  }
  if (
    message &&
    FAILURE_MESSAGE_REGEX.test(message) &&
    !SUCCESS_MESSAGE_REGEX.test(message)
  ) {
    return { ok: false, message };
  }
  return {
    ok: true,
    message: message || "OTP validated successfully.",
  };
};

export const evaluateSaveUserResponse = (
  response: unknown
): { ok: boolean; message: string } => {
  const message = extractApiMessage(response);

  if (response === -1 || response === "-1") {
    return {
      ok: false,
      message: "An account with this email or phone number already exists.",
    };
  }
  if (response === 0 || response === "0" || response === false) {
    return {
      ok: false,
      message: "Unable to create user account. Please verify your details.",
    };
  }
  if (hasExplicitFailureFlag(response)) {
    return {
      ok: false,
      message: message || "Unable to create user account.",
    };
  }
  if (
    message &&
    FAILURE_MESSAGE_REGEX.test(message) &&
    !SUCCESS_MESSAGE_REGEX.test(message)
  ) {
    return { ok: false, message };
  }
  return {
    ok: true,
    message:
      message && !/^-?\d+$/.test(message)
        ? message
        : "Registration successful! Please sign in.",
  };
};

export const evaluateUpdatePasswordResponse = (
  response: unknown
): { ok: boolean; message: string } => {
  const responseMessage = extractApiMessage(response);
  const responseRecord =
    typeof response === "object" &&
    response !== null &&
    !Array.isArray(response)
      ? (response as Record<string, unknown>)
      : null;

  const numericSuccess =
    (typeof response === "number" && response > 0) ||
    (/^\d+$/.test(responseMessage) && Number(responseMessage) > 0);

  const succeeded =
    response === true ||
    numericSuccess ||
    responseRecord?.success === true ||
    responseRecord?.Success === true ||
    /password updated successfully/i.test(responseMessage);

  if (succeeded && !hasExplicitFailureFlag(response)) {
    return {
      ok: true,
      message: "Password updated successfully. Please sign in.",
    };
  }

  if (/user not found/i.test(responseMessage)) {
    return {
      ok: false,
      message: "No active account was found with this email address.",
    };
  }
  if (/^-?\d+$/.test(responseMessage)) {
    return {
      ok: false,
      message: "Password was not updated. Verify the email address and try again.",
    };
  }

  return {
    ok: false,
    message:
      responseMessage || "Unable to update password. Please try again.",
  };
};

/**
 * Clears transient auth-flow keys left in sessionStorage by login/signup/verify steps.
 */
export const clearAuthFlowStorage = (): void => {
  try {
    sessionStorage.removeItem(PENDING_VERIFY_STORAGE_KEY);
    sessionStorage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
    sessionStorage.removeItem(LOGIN_OTP_STORAGE_KEY);
  } catch {
    // Ignore storage failures
  }
};

/**
 * Establishes the authenticated session in Zustand store from either
 * password login (`POST /api/login`) or OTP login (`POST /api/validateotp`).
 */
export const establishAuthSession = (
  response: LoginResponse | ValidateOtpResponse | unknown,
  setAuth: (payload: AuthPayload) => void,
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>
): boolean => {
  if (typeof response !== "object" || response === null) return false;
  const record = response as Record<string, unknown>;

  const rawToken =
    record.token ??
    record.Token ??
    record.accessToken ??
    record.AccessToken;
  const token = typeof rawToken === "string" ? rawToken.trim() : "";

  const userCandidate = (record.user ?? record.User) as AuthUser | undefined;
  const user: AuthUser | undefined =
    userCandidate && typeof userCandidate === "object"
      ? userCandidate
      : undefined;

  if (!token || !user) {
    return false;
  }

  const userRecord = user as Record<string, unknown>;
  const rawRoleId = userRecord.roleId ?? userRecord.RoleID ?? record.RoleID;
  const parsedRoleId = Number(rawRoleId);
  const roleId = Number.isFinite(parsedRoleId) ? parsedRoleId : null;
  const roleName = String(
    userRecord.roleName ?? userRecord.RoleName ?? record.RoleName ?? ""
  ).trim();

  let role: UserRole;
  if (
    roleId === USER_ROLE_IDS.ADMIN ||
    roleName.toLowerCase() === "admin"
  ) {
    role = USER_ROLES.ADMIN;
  } else if (
    roleId === USER_ROLE_IDS.USER ||
    roleName.toLowerCase() === "user"
  ) {
    role = USER_ROLES.USER;
  } else {
    role = normalizeRole(roleName);
  }

  const rawRefreshToken =
    record.refreshtoken ?? record.refreshToken ?? record.RefreshToken;
  const refreshToken =
    typeof rawRefreshToken === "string" && rawRefreshToken.trim()
      ? rawRefreshToken.trim()
      : null;

  const rawTenantId =
    userRecord.tenantId ??
    userRecord.TenantID ??
    userRecord.tenanId ??
    record.tenantId ??
    record.TenantID;
  const parsedTenantId = Number(rawTenantId);
  const tenantId =
    Number.isInteger(parsedTenantId) && parsedTenantId > 0
      ? parsedTenantId
      : null;

  const rawUserId =
    userRecord.userId ?? userRecord.UserID ?? record.userID ?? record.UserID;
  const parsedUserId = Number(rawUserId);
  const userId =
    Number.isFinite(parsedUserId) && parsedUserId > 0 ? parsedUserId : null;

  const email = String(
    userRecord.email ?? userRecord.Email ?? record.Email ?? ""
  ).trim();
  const fullName = String(
    userRecord.fullName ??
      userRecord.FullName ??
      userRecord.userName ??
      userRecord.UserName ??
      email
  ).trim();

  setAuth({
    token,
    refreshToken,
    role,
    userId,
    tenantId,
    roleId,
    roleName: roleName || null,
    email: email || null,
    name: fullName || null,
  });

  if (setUserRole) {
    setUserRole(role);
  }

  clearAuthFlowStorage();

  return true;
};

/**
 * Establishes the authenticated session in Zustand store from PulsePoint
 * `POST /Token` + `GET /User/FetchRoleInfo` responses.
 */
export const establishPulsePointSession = (
  tokenResponse: PulsePointTokenResponse,
  user: PulsePointLoginDto,
  setAuth: (payload: AuthPayload) => void,
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>
): boolean => {
  const token =
    typeof tokenResponse.access_token === "string"
      ? tokenResponse.access_token.trim()
      : "";
  if (!token || user.UserID == null || user.RoleID == null) {
    return false;
  }

  const roleId = Number(user.RoleID);
  const roleName = String(user.RoleName ?? "").trim();
  const role: UserRole =
    roleId === PULSEPOINT_ROLE_IDS.GROUP_ADMIN ||
    roleId === PULSEPOINT_ROLE_IDS.BUSINESS_ADMIN ||
    roleName.toLowerCase().includes("admin")
      ? USER_ROLES.ADMIN
      : normalizeRole(roleName);

  const refreshToken =
    typeof tokenResponse.refresh_token === "string" &&
    tokenResponse.refresh_token.trim()
      ? tokenResponse.refresh_token.trim()
      : null;

  const tenantId =
    user.TenantID != null && Number.isInteger(Number(user.TenantID)) && Number(user.TenantID) > 0
      ? Number(user.TenantID)
      : null;

  const email = String(user.Email ?? "").trim();
  const fullName =
    [user.FirstName, user.LastName]
      .map((part) => (typeof part === "string" ? part.trim() : ""))
      .filter(Boolean)
      .join(" ") || email;
  const modules = Array.isArray(user.Module) ? user.Module : null;

  setAuth({
    token,
    refreshToken,
    role,
    userId: Number(user.UserID),
    tenantId,
    tenantName: user.TenantName?.trim() || null,
    tenantPath: user.TenantPath?.trim() || null,
    roleId: Number.isFinite(roleId) ? roleId : null,
    roleName: roleName || null,
    email: email || null,
    name: fullName || null,
    modules,
  });

  if (setUserRole) {
    setUserRole(role);
  }

  clearAuthFlowStorage();

  return true;
};

/**
 * Resolves the post-login landing path, keeping a valid `from` path only if permitted
 * for the authenticated user's role/modules, otherwise using MVC's role landing route.
 */
export const resolvePostLoginTarget = (
  fromPath: string | undefined,
  fromSearch: string,
  authState: {
    roleId: number | null;
    tenantId: number | null;
    modules: PulsePointLoginDto["Module"] | null;
    userRole: UserRole | null;
  }
): string => {
  if (
    fromPath &&
    fromPath !== "/" &&
    fromPath !== "/login" &&
    isRouteAllowedForSession(fromPath, authState.modules, authState.userRole)
  ) {
    return `${fromPath}${fromSearch}`;
  }

  return getDefaultRouteForSession(
    authState.roleId,
    authState.tenantId,
    authState.modules,
    authState.userRole
  );
};

/**
 * Manages OTP resend countdown timer in seconds.
 */
export const useResendCooldown = (
  defaultSeconds = RESEND_OTP_COOLDOWN_SECONDS
) => {
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const startCooldown = useCallback(
    (seconds = defaultSeconds) => {
      setCooldown(seconds);
    },
    [defaultSeconds]
  );

  const resetCooldown = useCallback(() => {
    setCooldown(0);
  }, []);

  return { cooldown, startCooldown, resetCooldown };
};

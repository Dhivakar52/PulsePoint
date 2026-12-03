export const REQUEST_ACTION = {
  SIGNUP_OTP: 43,
  LOGIN_OTP: 44,
  FORGOT_PASSWORD_OTP: 45,
} as const;

export type RequestActionOtpType =
  (typeof REQUEST_ACTION)[keyof typeof REQUEST_ACTION];

export const DEFAULT_TENANT_ID = 1 as const;

export const USER_ROLE_IDS = {
  ADMIN: 1,
  USER: 2,
} as const;

export const DEFAULT_SIGNUP_ROLE_ID = USER_ROLE_IDS.USER;

export const REQUEST_ACTION_TYPES = {
  APPROVE: 1,
  REJECT: 2,
  WITHDRAW: 3,
  CLARIFICATION: 4,
  UNDER_MODIFICATION: 5,
  DELEGATED: 6,
  REMAINDER_INT: 7,
} as const;

export type RequestActionType =
  (typeof REQUEST_ACTION_TYPES)[keyof typeof REQUEST_ACTION_TYPES];

export const REQUEST_PARTICIPANT_ROLE_IDS = {
  REQUESTER: 34,
  APPROVER: 35,
  CC_USER: 36,
} as const;

export type RequestParticipantRoleId =
  (typeof REQUEST_PARTICIPANT_ROLE_IDS)[keyof typeof REQUEST_PARTICIPANT_ROLE_IDS];

export const ALLOWED_EMAIL_DOMAINS = [
  "srmtech.com",
  "srmus.edu.in",
  "srmpresidentoffice.in",
  "srmist.edu.in",
  "thefederal.in",
  "newgenmedia.in",
  "srmschools.org",
  "srmholdings.in",
  "srmap.edu.in",
] as const;

export type AllowedEmailDomain = (typeof ALLOWED_EMAIL_DOMAINS)[number];

export const ALLOWED_EMAIL_DOMAIN_ERROR =
  "Please enter an email address from an approved organization domain.";

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AllowedEmailValidationResult {
  isValid: boolean;
  normalizedEmail: string;
  error?: string;
}

/**
 * Validates that an email address has a valid format and matches one of
 * ALLOWED_EMAIL_DOMAINS via an exact case-insensitive domain match.
 */
export const validateAllowedEmail = (
  email: string,
  allowedDomains: readonly string[] = ALLOWED_EMAIL_DOMAINS
): AllowedEmailValidationResult => {
  const normalizedEmail = email.trim().toLowerCase();

  if (!normalizedEmail || !EMAIL_FORMAT_REGEX.test(normalizedEmail)) {
    return {
      isValid: false,
      normalizedEmail,
      error: "Enter a valid email address.",
    };
  }

  const parts = normalizedEmail.split("@");
  if (parts.length !== 2) {
    return {
      isValid: false,
      normalizedEmail,
      error: "Enter a valid email address.",
    };
  }

  const [localPart, domain] = parts;
  if (
    !localPart ||
    !domain ||
    localPart.startsWith(".") ||
    localPart.endsWith(".") ||
    localPart.includes("..") ||
    domain.includes("..")
  ) {
    return {
      isValid: false,
      normalizedEmail,
      error: "Enter a valid email address.",
    };
  }

  const allowedDomainSet = new Set(
    allowedDomains.map((allowed) => allowed.trim().toLowerCase())
  );

  if (!allowedDomainSet.has(domain)) {
    return {
      isValid: false,
      normalizedEmail,
      error: ALLOWED_EMAIL_DOMAIN_ERROR,
    };
  }

  return {
    isValid: true,
    normalizedEmail,
  };
};

export const isAllowedEmailDomain = (
  email: string,
  allowedDomains: readonly string[] = ALLOWED_EMAIL_DOMAINS
): boolean => validateAllowedEmail(email, allowedDomains).isValid;

export const MAX_SUPPORTING_FILE_SIZE_MB = 5 as const;
export const MAX_SUPPORTING_FILE_SIZE_BYTES =
  MAX_SUPPORTING_FILE_SIZE_MB * 1024 * 1024;
export const MAX_SUPPORTING_FILE_SIZE_ERROR = "Each file must not exceed 5 MB.";
export const MAX_SUPPORTING_FILE_SIZE_HELPER =
  "Maximum file size: 5 MB per file";

export { REQUEST_FIELD_IDS, type RequestFieldId } from './requestFieldConstants';


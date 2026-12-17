import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { getDefaultRouteForSession } from "@/config/menu.config";
import { toast } from "sonner";
import { ArrowLeft, KeyRound, Mail } from "lucide-react";
import type { UserRole } from "@/dataTypes/roles";
import { REQUEST_ACTION } from "@/constants/requestActionConstants";
import { OtpEmailPreviewModal } from "@/components/auth/OtpEmailPreviewModal";
import { generateOtp, validateOtp } from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import {
  AuthAlert,
  AuthInputField,
  AuthLayout,
  AuthOtpInput,
  AuthPrimaryButton,
  AuthSecondaryButton,
} from "./AuthComponents";
import {
  LOGIN_OTP_STORAGE_KEY,
  RESEND_OTP_COOLDOWN_SECONDS,
  establishAuthSession,
  evaluateGenerateOtpResponse,
  extractApiErrorMessage,
  extractApiMessage,
  isValidEmailFormat,
  useResendCooldown,
  validateOtpCode,
} from "./authHelpers";

interface LoginOtpPageProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

interface LoginOtpLocationState {
  email?: string;
  otpSent?: boolean;
  cooldownUntil?: number;
}

interface StoredLoginOtpState {
  email?: string;
  otpSent?: boolean;
  cooldownUntil?: number;
}

const readStoredLoginOtpState = (): StoredLoginOtpState => {
  try {
    const raw = sessionStorage.getItem(LOGIN_OTP_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as StoredLoginOtpState;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

const writeStoredLoginOtpState = (state: StoredLoginOtpState | null) => {
  try {
    if (!state) {
      sessionStorage.removeItem(LOGIN_OTP_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(LOGIN_OTP_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage failures
  }
};

export default function LoginOtpPage({ setUserRole }: LoginOtpPageProps) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginOtpLocationState | null) || null;
  const storedState = readStoredLoginOtpState();

  const initialEmail = (
    locationState?.email ??
    storedState.email ??
    ""
  ).trim();
  const initialOtpSent = Boolean(
    locationState?.email
      ? locationState.otpSent
      : storedState.otpSent && storedState.email
  );
  const initialCooldownUntil =
    locationState?.cooldownUntil ??
    (initialOtpSent ? storedState.cooldownUntil : undefined);

  const [email, setEmail] = useState(initialEmail);
  const [otpSent, setOtpSent] = useState(initialOtpSent);
  const [otpCode, setOtpCode] = useState("");
  const [cooldownUntil, setCooldownUntil] = useState<number | undefined>(
    initialCooldownUntil
  );
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(() =>
    initialOtpSent && initialEmail
      ? "OTP sent successfully. Enter the code to login."
      : null
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);
  const requestLockRef = useRef(false);

  const { cooldown, startCooldown, resetCooldown } = useResendCooldown();

  // Restore remaining resend countdown on mount if OTP was already sent prior to refresh
  useEffect(() => {
    if (!initialOtpSent || !initialCooldownUntil) return;
    const remaining = Math.ceil((initialCooldownUntil - Date.now()) / 1000);
    if (remaining > 0) {
      startCooldown(remaining);
    }
  }, [initialOtpSent, initialCooldownUntil, startCooldown]);

  useEffect(() => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail && !otpSent) {
      writeStoredLoginOtpState(null);
      return;
    }
    writeStoredLoginOtpState({
      email: trimmedEmail,
      otpSent,
      cooldownUntil,
    });
  }, [email, otpSent, cooldownUntil]);

  const clearFeedback = () => {
    setError(null);
    setSuccessMessage(null);
  };

  const resetOtpStepState = () => {
    setOtpSent(false);
    setOtpCode("");
    setCooldownUntil(undefined);
    resetCooldown();
  };

  const runLockedRequest = async (task: () => Promise<void>) => {
    if (requestLockRef.current || isLoading) return;
    requestLockRef.current = true;
    setIsLoading(true);
    try {
      await task();
    } finally {
      requestLockRef.current = false;
      setIsLoading(false);
    }
  };

  const sendLoginOtp = async (isResend = false) => {
    clearFeedback();

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      const msg = "Enter a valid email address.";
      setError(msg);
      toast.error(msg);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const response = await generateOtp(normalizedEmail);
        const evaluation = evaluateGenerateOtpResponse(response);
        if (!evaluation.ok) {
          setError(evaluation.message);
          toast.error(evaluation.message);
          return;
        }

        const nextCooldownUntil =
          Date.now() + RESEND_OTP_COOLDOWN_SECONDS * 1000;
        setEmail(normalizedEmail);
        setOtpSent(true);
        setOtpCode("");
        setCooldownUntil(nextCooldownUntil);
        startCooldown(RESEND_OTP_COOLDOWN_SECONDS);
        const msg = isResend
          ? "OTP resent successfully."
          : evaluation.message || "OTP sent successfully.";
        setSuccessMessage(msg);
        toast.success(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(
          err,
          isResend ? "Unable to resend OTP." : "Unable to send OTP."
        );
        setError(msg);
        toast.error(msg);
      }
    });
  };

  const handleOtpLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpSent) {
      await sendLoginOtp(false);
      return;
    }

    clearFeedback();

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      const msg = "Enter a valid email address.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const otpError = validateOtpCode(otpCode);
    if (otpError) {
      setError(otpError);
      toast.error(otpError);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const response = await validateOtp(
          REQUEST_ACTION.LOGIN_OTP,
          normalizedEmail,
          otpCode.trim()
        );

        if (establishAuthSession(response, setAuth, setUserRole)) {
          setOtpCode("");
          toast.success(
            extractApiMessage(response) || "Login successful"
          );
          const { roleId, tenantId, modules, userRole } =
            useAuthStore.getState();
          navigate(
            getDefaultRouteForSession(roleId, tenantId, modules, userRole),
            { replace: true }
          );
          return;
        }

        const msg =
          extractApiMessage(response) ||
          "OTP validation failed. Please try again.";
        setError(msg);
        toast.error(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Invalid or expired OTP.");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  const handleBackToLogin = () => {
    clearFeedback();
    resetOtpStepState();
    writeStoredLoginOtpState(null);
    navigate("/login", {
      state: email.trim() ? { email: email.trim() } : undefined,
    });
  };

  return (
    <AuthLayout>
      <div className="animate-[fadeIn_0.3s_ease-out]">
        <button
          type="button"
          disabled={isLoading}
          onClick={handleBackToLogin}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Password Login
        </button>

        <div className="mb-6">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 mb-4">
            <KeyRound className="w-5 h-5 text-[#008744]" />
          </div>

          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900">
              Login with OTP
            </h2>
            <button
              type="button"
              onClick={() => setIsEmailPreviewOpen(true)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 hover:border-emerald-300 text-[#008744] transition cursor-pointer shrink-0 shadow-2xs"
              title="OTP Preview"
              aria-label="OTP Preview"
            >
              <Mail className="w-4 h-4" />
            </button>
          </div>

          <p className="text-sm text-slate-500">
            {otpSent ? (
              <>
                Enter the verification code sent to{" "}
                <span className="font-semibold text-slate-800 break-all">
                  {email.trim()}
                </span>
              </>
            ) : (
              "Enter your registered email address to receive a one-time login code."
            )}
          </p>
        </div>

        <AuthAlert variant="success" message={successMessage} />
        <AuthAlert variant="error" message={error} />

        <form
          onSubmit={handleOtpLoginSubmit}
          className="space-y-4"
          noValidate
        >
          {!otpSent ? (
            <>
              <AuthInputField
                id="otp-login-email"
                label="Email Address"
                required
                type="email"
                value={email}
                disabled={isLoading}
                onChange={(val) => {
                  setEmail(val);
                  if (error) setError(null);
                }}
                placeholder="you@company.com"
                autoComplete="email"
                icon={<Mail className="w-4 h-4" />}
              />

              <AuthPrimaryButton
                isLoading={isLoading}
                loadingLabel="Sending OTP..."
              >
                <span>Send OTP</span>
              </AuthPrimaryButton>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span className="text-slate-600 truncate pr-2">
                  {email.trim()}
                </span>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    clearFeedback();
                    resetOtpStepState();
                  }}
                  className="text-[#008744] font-semibold hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Change
                </button>
              </div>

              <AuthOtpInput
                id="otp-login-code"
                value={otpCode}
                disabled={isLoading}
                onChange={(val) => {
                  setOtpCode(val);
                  if (error) setError(null);
                }}
                cooldown={cooldown}
                onResend={() => void sendLoginOtp(true)}
                isResending={isLoading}
              />

              <AuthPrimaryButton
                isLoading={isLoading}
                loadingLabel="Verifying..."
              >
                <span>Verify &amp; Login</span>
              </AuthPrimaryButton>
            </>
          )}

          <AuthSecondaryButton
            disabled={isLoading}
            onClick={handleBackToLogin}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Password Login</span>
          </AuthSecondaryButton>
        </form>
      </div>

      <OtpEmailPreviewModal
        isOpen={isEmailPreviewOpen}
        onClose={() => setIsEmailPreviewOpen(false)}
        recipientEmail={email.trim() || "user@srmtech.com"}
        previewOtp="111111"
        title="OTP Preview"
        showOtpBanner
      />
    </AuthLayout>
  );
}

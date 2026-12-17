import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, Mail, ShieldCheck } from "lucide-react";
import { REQUEST_ACTION } from "@/constants/requestActionConstants";
import type { UserRole } from "@/dataTypes/roles";
import { OtpEmailPreviewModal } from "@/components/auth/OtpEmailPreviewModal";
import { generateOtp, validateOtp } from "@/services/servicesApi";
import { getDefaultRouteForSession } from "@/config/menu.config";
import { useAuthStore } from "@/store/useAuthStore";
import {
  AuthAlert,
  AuthLayout,
  AuthOtpInput,
  AuthPrimaryButton,
  AuthSecondaryButton,
} from "./AuthComponents";
import {
  PENDING_VERIFY_STORAGE_KEY,
  establishAuthSession,
  evaluateGenerateOtpResponse,
  extractApiErrorMessage,
  extractApiMessage,
  useResendCooldown,
  validateOtpCode,
} from "./authHelpers";

interface VerifyProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

interface PendingVerifyState {
  email?: string;
  phone?: string;
  source?: "login" | "signup";
}

const readPendingVerify = (): PendingVerifyState => {
  try {
    const raw = sessionStorage.getItem(PENDING_VERIFY_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as PendingVerifyState;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

export default function Verify({ setUserRole }: VerifyProps) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as PendingVerifyState | null) || null;
  const storedVerify = readPendingVerify();

  const initialEmail = (locationState?.email ?? storedVerify.email ?? "").trim();
  const initialSource = locationState?.source ?? storedVerify.source ?? "login";
  const initialPhone = locationState?.phone ?? storedVerify.phone;

  const [email] = useState(initialEmail);
  const [source] = useState<"login" | "signup">(initialSource);
  const [phone] = useState<string | undefined>(initialPhone);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);
  const requestLockRef = useRef(false);

  const { cooldown, startCooldown, resetCooldown } = useResendCooldown();

  useEffect(() => {
    if (!email) return;
    try {
      sessionStorage.setItem(
        PENDING_VERIFY_STORAGE_KEY,
        JSON.stringify({ email, phone, source })
      );
    } catch {
      // Ignore storage failures
    }
  }, [email, phone, source]);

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

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!email.trim()) {
      const msg = "Email address not found. Please sign in again.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const otpError = validateOtpCode(otp);
    if (otpError) {
      setError(otpError);
      toast.error(otpError);
      return;
    }

    const otpType =
      source === "signup"
        ? REQUEST_ACTION.SIGNUP_OTP
        : REQUEST_ACTION.LOGIN_OTP;

    await runLockedRequest(async () => {
      try {
        const response = await validateOtp(otpType, email.trim(), otp.trim());

        if (establishAuthSession(response, setAuth, setUserRole)) {
          setOtp("");
          toast.success(extractApiMessage(response) || "Login successful");
          const { roleId, tenantId, modules, userRole } =
            useAuthStore.getState();
          navigate(
            getDefaultRouteForSession(roleId, tenantId, modules, userRole),
            { replace: true }
          );
          return;
        }

        const msg = extractApiMessage(response) || "OTP validation failed";
        setError(msg);
        toast.error(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Invalid or expired OTP.");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  const handleResendOtp = async () => {
    setError(null);
    setSuccessMessage(null);

    if (!email.trim()) {
      const msg = "Email address not found";
      setError(msg);
      toast.error(msg);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const response = await generateOtp(email.trim());
        const evaluation = evaluateGenerateOtpResponse(response);
        if (!evaluation.ok) {
          setError(evaluation.message);
          toast.error(evaluation.message);
          return;
        }

        setOtp("");
        startCooldown();
        const msg = "OTP resent successfully";
        setSuccessMessage(msg);
        toast.success(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Unable to resend OTP");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  const handleBack = () => {
    setError(null);
    setSuccessMessage(null);
    setOtp("");
    resetCooldown();

    if (source === "signup") {
      navigate("/create-account", {
        state: { email, phone },
      });
      return;
    }

    try {
      sessionStorage.removeItem(PENDING_VERIFY_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    navigate("/login");
  };

  return (
    <AuthLayout>
      <div className="animate-[fadeIn_0.3s_ease-out]">
        <div className="mb-6">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-100 mb-4">
            <ShieldCheck className="w-6 h-6 text-[#008744]" />
          </div>
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900">
              Verify your identity
            </h2>
            <button
              type="button"
              onClick={() => setIsEmailPreviewOpen(true)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-[#008744] transition cursor-pointer shrink-0"
              title="Preview OTP Email"
              aria-label="Preview OTP Email"
            >
              <Mail className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-500 leading-relaxed">
            {email ? (
              <>
                Enter the security code sent to{" "}
                <span className="font-semibold text-slate-800 break-all">
                  {email}
                </span>
              </>
            ) : (
              "No active verification email found. Return to login or create an account to continue."
            )}
          </p>
        </div>

        <AuthAlert variant="success" message={successMessage} />
        <AuthAlert variant="error" message={error} />

        <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
          <AuthOtpInput
            id="login-otp"
            value={otp}
            disabled={isLoading}
            onChange={(val) => {
              setOtp(val);
              if (error) setError(null);
            }}
            cooldown={cooldown}
            onResend={() => void handleResendOtp()}
            isResending={isLoading}
          />

          <AuthPrimaryButton isLoading={isLoading} loadingLabel="Verifying...">
            <span>Verify &amp; Continue</span>
          </AuthPrimaryButton>

          <AuthSecondaryButton disabled={isLoading} onClick={handleBack}>
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>
              {source === "signup" ? "Back to create account" : "Back to login"}
            </span>
          </AuthSecondaryButton>
        </form>
      </div>

      <OtpEmailPreviewModal
        isOpen={isEmailPreviewOpen}
        onClose={() => setIsEmailPreviewOpen(false)}
        recipientEmail={email}
      />
    </AuthLayout>
  );
}

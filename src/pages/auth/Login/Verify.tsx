// src/pages/auth/Login/Verify.tsx
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import srmLogo from "../../../assets/images/srm_login_logo.png";
import loginBg from "../../../assets/images/login_left_img.png";
import {
  USER_ROLES,
  normalizeRole,
  type UserRole,
} from "../../../dataTypes/roles";
import { toast } from "sonner";
import { OtpEmailPreviewModal } from "@/components/auth/OtpEmailPreviewModal";
import { validateOtp, generateOtp } from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ArrowLeft,
  Mail,
  ShieldCheck,
  AlertCircle,
  Loader2,
} from "lucide-react";

const PENDING_VERIFY_STORAGE_KEY = "easyapprove_pending_verify";
const SIGNUP_DRAFT_STORAGE_KEY = "easyapprove_signup_draft";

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

const getApiErrorMessage = (error: unknown, fallback: string): string => {
  if (typeof error === "object" && error !== null && "response" in error) {
    const response = (error as { response?: { data?: { message?: unknown } } })
      .response;
    if (
      typeof response?.data?.message === "string" &&
      response.data.message.trim()
    ) {
      return response.data.message;
    }
  }
  return fallback;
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
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);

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

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!email.trim()) {
      toast.error("Email address not found. Please sign in again.");
      return;
    }

    if (!otp.trim()) {
      toast.error("Enter OTP");
      return;
    }

    if (otp.trim().length !== 4) {
      toast.error("Enter valid 4-digit OTP");
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const response = await validateOtp({
        email: email.trim(),
        otp: otp.trim(),
      });

      const responseRecord = response as unknown as Record<string, unknown>;
      const token =
        response.token ||
        (typeof responseRecord.Token === "string"
          ? responseRecord.Token
          : undefined) ||
        (typeof responseRecord.accessToken === "string"
          ? responseRecord.accessToken
          : undefined);
      const user =
        response.user ||
        (responseRecord.User as typeof response.user | undefined);

      if (!token || !user) {
        toast.error(response.message || "OTP validation failed");
        return;
      }

      let role: UserRole;

      if (
        Number(user.roleId) === 1 ||
        String(user.roleName || "").toLowerCase() === "admin"
      ) {
        role = USER_ROLES.ADMIN;
      } else if (
        Number(user.roleId) === 2 ||
        String(user.roleName || "").toLowerCase() === "user"
      ) {
        role = USER_ROLES.USER;
      } else {
        role = normalizeRole(user.roleName);
      }

      const refreshToken =
        response.refreshtoken ||
        (typeof responseRecord.refreshToken === "string"
          ? responseRecord.refreshToken
          : undefined) ||
        (typeof responseRecord.RefreshToken === "string"
          ? responseRecord.RefreshToken
          : undefined);
      const userRecord = user as unknown as Record<string, unknown>;
      const roleName = String(
        user.roleName ?? userRecord.RoleName ?? ""
      ).trim();
      const tenantId = Number(
        user.tenanId ?? user.tenantId ?? user.TenantID
      );
      const parsedUserId = Number(user.userId ?? userRecord.UserID);

      // Update Zustand Auth Store (No localStorage)
      setAuth({
        token,
        refreshToken,
        role,
        userId: Number.isFinite(parsedUserId) && parsedUserId > 0 ? parsedUserId : null,
        tenantId: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null,
        roleId: user.roleId,
        roleName: roleName || null,
        email: user.email,
        name: user.fullName || user.userName || user.email,
      });

      if (setUserRole) {
        setUserRole(role);
      }

      try {
        sessionStorage.removeItem(PENDING_VERIFY_STORAGE_KEY);
        sessionStorage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
      } catch {
        // Ignore storage failures
      }

      toast.success("Login successful");

      navigate("/dashboard", { replace: true });
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Invalid OTP"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!email.trim()) {
      toast.error("Email address not found");
      return;
    }

    try {
      setIsLoading(true);

      await generateOtp(email.trim());

      setOtp("");
      setError(null);

      toast.success("OTP resent successfully");
    } catch (err: unknown) {
      toast.error(getApiErrorMessage(err, "Unable to resend OTP"));
    } finally {
      setIsLoading(false);
    }
  };

  const handleBack = () => {
    setError(null);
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
    navigate("/");
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white selection:bg-[#008744] selection:text-white">
      {/* Left Promotional Panel matching Reference Website screenshot */}
      <div
        className="w-full lg:w-1/2 min-h-[380px] lg:min-h-screen relative p-8 sm:p-12 lg:p-16 flex flex-col justify-between overflow-hidden bg-[#007A3D]"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundColor: "#007A3D",
        }}
      >
        {/* Subtle geometric overlay glow */}
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#007A3D]/20 to-[#005c2e]/60 pointer-events-none" />

        {/* Top Header with SRM Group Logo */}
        <div className="relative z-10 flex items-center gap-3">
          <img
            src={srmLogo}
            alt="SRM GROUP Logo"
            className="h-10 sm:h-12 w-auto object-contain brightness-0 invert"
          />
        </div>

        {/* Center Promotional Graphic and Copy */}
        <div className="relative z-10 my-auto py-10 sm:py-16">
          <h1 className="text-3xl sm:text-4xl lg:text-[40px] font-bold text-white tracking-tight leading-tight mb-4">
            Welcome to  Sameeksha <br className="hidden sm:inline" />
          </h1>
          <p className="text-sm sm:text-base text-white/90 leading-relaxed max-w-lg font-normal">
            Discover, manage, and streamline approvals with Sameeksha. <br />
            Submit requests, track approval progress, collaborate with
            approvers, and simplify your organization's approval workflow
            — all in one place.
          </p>
        </div>

        {/* Footer info */}
        <div className="relative z-10 text-xs text-white/70">
          <span>
            &copy; {new Date().getFullYear()} SRM Technologies. All rights
            reserved.
          </span>
        </div>
      </div>

      {/* Right Verify Identity Form Panel matching Reference Screenshot */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-8 lg:p-12 bg-slate-50">
        <div className="w-full max-w-[440px] bg-white rounded-2xl border border-slate-200/80 shadow-xl shadow-slate-200/60 p-6 sm:p-8">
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
                    Enter the 4-digit code sent to{" "}
                    <span className="font-semibold text-slate-800 break-all">
                      {email}
                    </span>
                  </>
                ) : (
                  "No active verification email found. Return to login or create an account to continue."
                )}
              </p>
            </div>

            {error && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{error}</span>
              </div>
            )}

            <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
              <div>
                <label
                  htmlFor="login-otp"
                  className="block text-xs font-semibold text-slate-700 mb-2"
                >
                  Security Code
                </label>
                <input
                  id="login-otp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))}
                  className="w-full text-center text-3xl font-mono tracking-[0.8em] font-bold py-3.5 bg-slate-50/60 focus:bg-white rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all placeholder:text-slate-300"
                  placeholder="••••"
                  autoComplete="one-time-code"
                  autoFocus
                />
                <p className="text-center text-xs text-slate-500 mt-3">
                  Didn&apos;t receive the code?{" "}
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={isLoading}
                    className="text-[#008744] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                  >
                    Resend
                  </button>
                </p>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-2.5 px-4 rounded-xl bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-lg shadow-emerald-600/15 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
              >
                {isLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <span>Verify &amp; Continue</span>
                )}
              </button>

              <button
                type="button"
                onClick={handleBack}
                className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 text-sm font-medium transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                {source === "signup" ? "Back to create account" : "Back to login"}
              </button>
            </form>
          </div>
        </div>
      </div>

      {/* OTP Email Template Preview Modal */}
      <OtpEmailPreviewModal
        isOpen={isEmailPreviewOpen}
        onClose={() => setIsEmailPreviewOpen(false)}
        recipientEmail={email}
      />
    </div>
  );
}

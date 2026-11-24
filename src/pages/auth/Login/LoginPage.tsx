// src/pages/auth/Login/LoginPage.tsx
import React, { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import srmLogo from "../../../assets/images/srm_login_logo.png";
import loginBg from "../../../assets/images/login_left_img.png";
import { USER_ROLES, normalizeRole, type UserRole } from "../../../dataTypes/roles";
import { toast } from "sonner";
import { ArrowLeft, Eye, EyeOff } from "lucide-react";
// import { emailService } from "@/services/emailService";
// import { OTP_EMAIL_CONFIG } from "@/templates/email/otpEmailTemplate";
import { OtpEmailPreviewModal } from "@/components/auth/OtpEmailPreviewModal";
import {
  loginUser,
  validateOtp,
  generateOtp,
  updateUserPassword,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
// import { USER_ROLES } from "../../../dataTypes/roles";

interface LoginProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

export default function LoginPage({ setUserRole }: LoginProps) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const [step, setStep] = useState<"credentials" | "otp" | "forgot-password">("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [otp, setOtp] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();

  // Helper to authenticate user and redirect to intended destination (optional fallback)
  const _authenticateUser = (targetEmail: string, targetRole: UserRole) => {
    let targetName = "Demo User";
    if (targetRole === USER_ROLES.ADMIN) {
      targetName = "Demo Admin";
    } else if (targetRole === USER_ROLES.APPROVER) {
      targetName = targetEmail.includes("karthik") ? "Karthik Subramanian" : "Demo Approver";
    }

    setAuth({
      token: "demo_token_" + Date.now(),
      role: targetRole,
      userId: targetRole === USER_ROLES.ADMIN ? 1 : 2,
      roleId: targetRole === USER_ROLES.ADMIN ? 1 : 2,
      email: targetEmail,
      name: targetName,
    });

    if (setUserRole) {
      setUserRole(targetRole);
    }

    const fromState = (location.state as any)?.from;
    const returnPath = fromState ? `${fromState.pathname || ""}${fromState.search || ""}` : null;
    const targetPath = returnPath && returnPath !== "/" ? returnPath : "/home";

    navigate(targetPath, { replace: true });
  };
  void _authenticateUser;


  
  const handleCredentialsSubmit = async (
  e: React.FormEvent
) => {
  e.preventDefault();

  if (!email.trim() || !password.trim()) {
    toast.error("Enter email and password");
    return;
  }

  try {
    setIsLoading(true);

    const response = await loginUser({
      email: email.trim(),
      password,
    });

    if (response.otpRequired) {
      setEmail(response.email || email.trim());
      setStep("otp");
      setOtp("");
      toast.success("OTP sent successfully");
    } else {
      toast.error(response.message || "Login failed");
    }
  } catch (error: any) {
    toast.error(
      error?.response?.data?.message || "Invalid email or password"
    );
  } finally {
    setIsLoading(false);
  }
};

const getPasswordUpdateMessage = (value: unknown): string => {
  if (typeof value === "string" || typeof value === "number") return String(value);
  if (Array.isArray(value)) return getPasswordUpdateMessage(value[0]);
  if (typeof value !== "object" || value === null) return "";

  const result = value as Record<string, unknown>;
  for (const key of ["ForgotPassword", "forgotPassword", "message", "Message", "result", "Result", "data", "Data"]) {
    if (result[key] !== undefined && result[key] !== null) {
      return getPasswordUpdateMessage(result[key]);
    }
  }
  return "";
};

const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
  e.preventDefault();
  setError(null);

  const normalizedEmail = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    setError("Enter a valid email address.");
    return;
  }
  if (!newPassword) {
    setError("Enter a new password.");
    return;
  }
  if (!confirmPassword) {
    setError("Confirm your new password.");
    return;
  }
  if (newPassword !== confirmPassword) {
    setError("New password and confirmation do not match.");
    return;
  }

  try {
    setIsLoading(true);
    const response = await updateUserPassword({
      userEmail: normalizedEmail,
      password: newPassword,
    });
    const responseMessage = getPasswordUpdateMessage(response);
    const responseRecord =
      typeof response === "object" && response !== null && !Array.isArray(response)
        ? response as Record<string, unknown>
        : null;
    const succeeded =
      response === true ||
      response === 1 ||
      response === "1" ||
      responseRecord?.success === true ||
      responseRecord?.Success === true ||
      /password updated successfully/i.test(responseMessage);

    if (!succeeded) {
      if (/user not found/i.test(responseMessage)) {
        throw new Error("No active account was found with this email address.");
      }
      if (/^-?\d+$/.test(responseMessage)) {
        throw new Error("Password was not updated. Verify the email address and try again.");
      }
      throw new Error(responseMessage || "Unable to update password. Please try again.");
    }

    toast.success("Password updated successfully. Please sign in.");
    setEmail(normalizedEmail);
    setPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setStep("credentials");
  } catch (error: unknown) {
    const errorResponse =
      typeof error === "object" && error !== null && "response" in error
        ? (error as { response?: { data?: unknown } }).response?.data
        : undefined;
    const responseMessage = getPasswordUpdateMessage(errorResponse);
    const message = /user not found/i.test(responseMessage)
      ? "No active account was found with this email address."
      : responseMessage || (error instanceof Error ? error.message : "Unable to update password. Please try again.");
    setError(message);
    toast.error(message);
  } finally {
    setIsLoading(false);
  }
};

const handleOtpSubmit = async (
  e: React.FormEvent
) => {
  e.preventDefault();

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

    const token = response.token || (response as any).Token || (response as any).accessToken;
    const user = response.user || (response as any).User;

    if (!token || !user) {
      toast.error(response.message || "OTP validation failed");
      return;
    }

    let role: UserRole;

    if (Number(user.roleId) === 1 || String(user.roleName || "").toLowerCase() === "admin") {
      role = USER_ROLES.ADMIN;
    } else if (Number(user.roleId) === 2 || String(user.roleName || "").toLowerCase() === "user") {
      role = USER_ROLES.USER;
    } else {
      role = normalizeRole(user.roleName);
    }

    const refreshToken = response.refreshtoken || (response as any).refreshToken || (response as any).RefreshToken;

    // Update Zustand Auth Store (No localStorage)
    setAuth({
      token,
      refreshToken,
      role,
      userId: user.userId,
      roleId: user.roleId,
      email: user.email,
      name: user.fullName || user.userName || user.email,
    });

    if (setUserRole) {
      setUserRole(role);
    }

    toast.success("Login successful");

    const fromState = (location.state as any)?.from;
    const returnPath = fromState
      ? `${fromState.pathname || ""}${fromState.search || ""}`
      : null;

    if (returnPath && returnPath !== "/") {
      navigate(returnPath, { replace: true });
    } else if (role === USER_ROLES.ADMIN) {
      navigate("/admin", { replace: true });
    } else {
      navigate("/home", { replace: true });
    }
  } catch (error: any) {
    toast.error(
      error?.response?.data?.message || "Invalid OTP"
    );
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
  } catch (error: any) {
    toast.error(
      error?.response?.data?.message || "Unable to resend OTP"
    );
  } finally {
    setIsLoading(false);
  }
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
            Welcome to the Easy Approve <br className="hidden sm:inline" />
          </h1>
          <p className="text-sm sm:text-base text-white/90 leading-relaxed max-w-lg font-normal">
            Discover, manage, and streamline approvals with EasyApprove.
            Submit requests, track approval progress, collaborate with
            approvers, and simplify your organization's approval workflow
            — all in one place.
          </p>
        </div>

        {/* Footer info */}
        <div className="relative z-10 text-xs text-white/70">
          <span>&copy; {new Date().getFullYear()} SRM Technologies. All rights reserved.</span>
        </div>
      </div>

      {/* Right Sign-in Form Panel matching Reference Screenshot */}
      <div className="w-full lg:w-1/2 min-h-[500px] lg:min-h-screen flex items-center justify-center p-6 sm:p-12 bg-white">
        <div className="w-full max-w-[420px]">
          {step === "credentials" ? (
            <div>
              {/* Heading with Mail Icon to Preview OTP Email Template */}
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-1">
                    Welcome Back!
                  </h2>
                  <p className="text-sm text-slate-500">Sign in to your account</p>
                </div>
                {/* <button
                  type="button"
                  onClick={() => setIsEmailPreviewOpen(true)}
                  className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Preview OTP Verification Email Template"
                  aria-label="Preview OTP Verification Email Template"
                >
                  <Mail className="w-4 h-4 text-emerald-600" />
                  <span className="hidden sm:inline text-xs font-semibold">Preview Email</span>
                </button> */}
              </div>

              {error && (
                <div className="p-3 mb-5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <i className="fa-solid fa-circle-exclamation shrink-0"></i>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleCredentialsSubmit} className="space-y-5" noValidate>
                {/* Email Address */}
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    autoComplete="username"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008744]/20 focus:border-[#008744] transition"
                  />
                </div>

                {/* Password with Eye icon toggle */}
                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      autoComplete="current-password"
                      className="w-full pl-3.5 pr-10 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008744]/20 focus:border-[#008744] transition"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition cursor-pointer"
                      title={showPassword ? "Hide password" : "Show password"}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Remember me & Forgot Password */}
                <div className="flex items-center justify-between text-xs">
                  <label className="flex items-center gap-2 text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={rememberMe}
                      onChange={(e) => setRememberMe(e.target.checked)}
                      className="rounded border-slate-300 text-[#008744] focus:ring-[#008744] h-3.5 w-3.5"
                    />
                    <span>Remember me</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setError(null);
                      setNewPassword("");
                      setConfirmPassword("");
                      setStep("forgot-password");
                    }}
                    className="text-[#008744] hover:underline font-medium cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>

                {/* Sign In Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                  ) : null}
                  <span>Sign In</span>
                </button>

                {/* Don't have an account? Sign up */}
                {/* <div className="text-center text-xs text-slate-600 pt-1">
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => fillDemoAccount("user@srmtech.com", "123")}
                    className="text-[#008744] font-semibold hover:underline cursor-pointer"
                  >
                    Sign up
                  </button>
                </div> */}
              </form>

              {/* Quick One-Click Demo Access Box */}
              <div className="mt-8 pt-5 border-t border-slate-100">
                {/* <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Quick Demo Accounts
                  </span>
                  <span className="text-[11px] font-mono text-slate-400">pwd: 123</span>
                </div> */}
              </div>
            </div>
          ) : step === "forgot-password" ? (
            <div>
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNewPassword("");
                  setConfirmPassword("");
                  setStep("credentials");
                }}
                className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-[#008744] transition mb-6"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Login
              </button>
              <div className="mb-6">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-1">
                  Forgot Password?
                </h2>
                <p className="text-sm text-slate-500">
                  Enter your account email and choose a new password.
                </p>
              </div>

              {error && (
                <div className="p-3 mb-5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <i className="fa-solid fa-circle-exclamation shrink-0"></i>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleForgotPasswordSubmit} className="space-y-5" noValidate>
                <div>
                  <label htmlFor="forgot-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    id="forgot-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email"
                    autoComplete="email"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008744]/20 focus:border-[#008744] transition"
                  />
                </div>
                <div>
                  <label htmlFor="new-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    New Password
                  </label>
                  <input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new password"
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008744]/20 focus:border-[#008744] transition"
                  />
                </div>
                <div>
                  <label htmlFor="confirm-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Confirm New Password
                  </label>
                  <input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter new password"
                    autoComplete="new-password"
                    className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#008744]/20 focus:border-[#008744] transition"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? <i className="fa-solid fa-circle-notch fa-spin"></i> : null}
                  <span>Update Password</span>
                </button>
              </form>
            </div>
          ) : (
            /* STEP 2: OTP Verification Screen */
            <div>
              <div className="mb-6 flex items-center justify-between">
                <div className="text-left">
                  <h2 className="text-2xl font-bold tracking-tight text-slate-900 mb-1">
                    Two-Factor Authentication
                  </h2>
                  <p className="text-xs text-slate-500">Enter the verification code to continue</p>
                </div>
                {/* Mail Icon at top of OTP area */}
                {/* <button
                  type="button"
                  onClick={() => setIsEmailPreviewOpen(true)}
                  className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-emerald-50 hover:border-emerald-300 text-slate-600 hover:text-emerald-700 shadow-2xs transition-colors cursor-pointer flex items-center gap-1.5"
                  title="Preview OTP Verification Email Template"
                  aria-label="Preview OTP Verification Email Template"
                >
                  <Mail className="w-4 h-4 text-emerald-600" />
                  <span className="hidden sm:inline text-xs font-semibold">Email Preview</span>
                </button> */}
              </div>

              {/* Email Notification Notice with Dynamic Expiry and Security Advisory */}
              {/* <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-100 text-slate-700 mb-4">
                <div className="text-xs space-y-1.5">
                  <p className="font-medium text-slate-800">
                    A verification OTP has been dispatched to:
                  </p>
                  <p className="font-mono text-emerald-800 font-semibold truncate">
                    {email || "user@srmtech.com"}
                  </p>
                  <div className="pt-2 border-t border-emerald-100/80 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Valid duration: <strong className="text-emerald-700">{OTP_EMAIL_CONFIG.DEFAULT_EXPIRY_MINUTES} mins</strong></span>
                    <button
                      type="button"
                      onClick={() => setIsEmailPreviewOpen(true)}
                      className="text-emerald-700 hover:text-emerald-900 font-semibold underline flex items-center gap-1 cursor-pointer"
                    >
                      <Mail size={12} /> View HTML Email Template
                    </button>
                  </div>
                </div>
              </div> */}

              {/* Security Advisory */}
              {/* <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/80 mb-4 text-[11px] text-slate-600 leading-relaxed">
                <strong className="text-slate-800">Security Note:</strong> Do not share this OTP with anyone. EasyApprove administrators will never ask for your code.
              </div> */}

              {/* Testing Prototype Notice */}
              {/* <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200/80 mb-4 flex items-center justify-between text-xs text-amber-900">
                <span className="font-medium">Testing OTP:</span>
                <span className="font-mono font-bold bg-white px-2 py-0.5 rounded border border-amber-300 text-amber-800 tracking-wider">
                  1111
                </span>
              </div> */}

              {error && (
                <div className="p-3 mb-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                  <i className="fa-solid fa-circle-exclamation shrink-0"></i>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleOtpSubmit} className="space-y-4" noValidate>
                <div>
                  <label
                    htmlFor="login-otp"
                    className="block text-center text-xs font-semibold text-slate-700 mb-2"
                  >
                    Enter 4-Digit Security Code
                  </label>
                  <input
                    id="login-otp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]*"
                    maxLength={4}
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    className="w-full text-center text-2xl font-mono tracking-[0.6em] font-bold py-2.5 bg-slate-50/50 focus:bg-white rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-[#008744]/20 focus:border-[#008744] transition"
                    placeholder="••••"
                    autoComplete="one-time-code"
                    autoFocus
                  />
                  <p className="text-center text-xs text-slate-400 mt-2">
                    Didn&apos;t receive code?{" "}
                    <button
                      type="button"
                      onClick={handleResendOtp}
                      className="text-[#008744] font-semibold hover:underline cursor-pointer"
                    >
                      Resend OTP
                    </button>
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isLoading ? (
                    <i className="fa-solid fa-circle-notch fa-spin"></i>
                  ) : null}
                  <span>Verify OTP</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep("credentials");
                  }}
                  className="w-full py-2.5 px-4 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 text-sm font-medium transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <span>Back to Login</span>
                </button>
              </form>
            </div>
          )}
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

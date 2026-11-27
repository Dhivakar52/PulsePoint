// src/pages/auth/Login/LoginPage.tsx
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import srmLogo from "../../../assets/images/srm_login_logo.png";
import loginBg from "../../../assets/images/login_left_img.png";
import { USER_ROLES, normalizeRole, type UserRole } from "../../../dataTypes/roles";
import { toast } from "sonner";
import { OtpEmailPreviewModal } from "@/components/auth/OtpEmailPreviewModal";
import {
  loginUser,
  validateOtp,
  generateOtp,
  updateUserPassword,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  Lock,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Phone,
  UserPlus,
} from "lucide-react";

interface LoginProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

// ✅ Allowed signup domains
const ALLOWED_SIGNUP_DOMAINS = [
  "srmtech.com",
  "srmhospital.com",
  "srmuniversity.edu.in",
  "puthiyathalaimurai.com",
  "srmmhs.com",
  "newgenmedia.in",
  "srmist.edu.in",
  "srmpresidentoffice.in"

] as const;

const isAllowedSignupEmail = (value: string): boolean => {
  const normalized = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) return false;
  const domain = normalized.split("@")[1];
  return ALLOWED_SIGNUP_DOMAINS.includes(domain as (typeof ALLOWED_SIGNUP_DOMAINS)[number]);
};

export default function LoginPage({ setUserRole }: LoginProps) {
  const setAuth = useAuthStore((state) => state.setAuth);

  const [step, setStep] = useState<
    "credentials" | "otp" | "forgot-password" | "signup"
  >("credentials");

  // Login state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [otp, setOtp] = useState("");

  // Forgot password state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Signup state (static UI only)
  const [signupEmail, setSignupEmail] = useState("");
  const [signupPhone, setSignupPhone] = useState("");
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] =
    useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isEmailPreviewOpen, setIsEmailPreviewOpen] = useState(false);
  const navigate = useNavigate();

  // Helper to authenticate user and redirect directly to Dashboard
  const _authenticateUser = (targetEmail: string, targetRole: UserRole) => {
    let targetName = "Demo User";
    if (targetRole === USER_ROLES.ADMIN) {
      targetName = "Demo Admin";
    } else if (targetRole === USER_ROLES.APPROVER) {
      targetName = targetEmail.includes("karthik")
        ? "Karthik Subramanian"
        : "Demo Approver";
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

    navigate("/dashboard", { replace: true });
  };
  void _authenticateUser;

  const handleCredentialsSubmit = async (e: React.FormEvent) => {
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
    if (typeof value === "string" || typeof value === "number")
      return String(value);
    if (Array.isArray(value)) return getPasswordUpdateMessage(value[0]);
    if (typeof value !== "object" || value === null) return "";

    const result = value as Record<string, unknown>;
    for (const key of [
      "ForgotPassword",
      "forgotPassword",
      "message",
      "Message",
      "result",
      "Result",
      "data",
      "Data",
    ]) {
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
        typeof response === "object" &&
          response !== null &&
          !Array.isArray(response)
          ? (response as Record<string, unknown>)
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
          throw new Error(
            "No active account was found with this email address."
          );
        }
        if (/^-?\d+$/.test(responseMessage)) {
          throw new Error(
            "Password was not updated. Verify the email address and try again."
          );
        }
        throw new Error(
          responseMessage || "Unable to update password. Please try again."
        );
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
        : responseMessage ||
        (error instanceof Error
          ? error.message
          : "Unable to update password. Please try again.");
      setError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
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

      const token =
        response.token ||
        (response as any).Token ||
        (response as any).accessToken;
      const user = response.user || (response as any).User;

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
        (response as any).refreshToken ||
        (response as any).RefreshToken;
      const roleName = String(
        user.roleName ?? (user as Record<string, unknown>).RoleName ?? ""
      ).trim();
      const tenantId = Number(
        user.tenanId ?? user.tenantId ?? user.TenantID
      );

      // Update Zustand Auth Store (No localStorage)
      setAuth({
        token,
        refreshToken,
        role,
        userId: user.userId,
        tenantId: Number.isInteger(tenantId) && tenantId > 0 ? tenantId : null,
        roleId: user.roleId,
        roleName: roleName || null,
        email: user.email,
        name: user.fullName || user.userName || user.email,
      });

      if (setUserRole) {
        setUserRole(role);
      }

      toast.success("Login successful");

      navigate("/dashboard", { replace: true });
    } catch (error: any) {
      toast.error(error?.response?.data?.message || "Invalid OTP");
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
      toast.error(error?.response?.data?.message || "Unable to resend OTP");
    } finally {
      setIsLoading(false);
    }
  };

  // Static signup submit — domain-restricted validation
  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const normalizedEmail = signupEmail.trim().toLowerCase();

    // 1) Format check
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setError("Enter a valid email address.");
      return;
    }

    // 2) Domain whitelist check
    if (!isAllowedSignupEmail(normalizedEmail)) {
      setError(
        "This email domain is not allowed. Please use an official SRM Group email (srmpresidentoffice.in, srmtech.com, srmhospital.com, srmuniversity.edu.in, puthiyathalaimurai.com, srmmhs.com,newgenmedia.in,srmist.edu.in)."
      );
      return;
    }

    // 3) Phone check
    if (signupPhone.length !== 10) {
      setError("Enter a valid 10-digit phone number.");
      return;
    }

    // 4) Password checks
    if (!signupPassword) {
      setError("Enter a password.");
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setError("Password and confirmation do not match.");
      return;
    }

    toast.success("Sign up successful! You can now sign in with your email.");
    // Optionally reset the form and return to sign-in
    setSignupEmail("");
    setSignupPhone("");
    setSignupPassword("");
    setSignupConfirmPassword("");
    setStep("credentials");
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

      {/* Right Sign-in Form Panel matching Reference Screenshot */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-8 lg:p-12 bg-slate-50">
        <div className="w-full max-w-[440px] bg-white rounded-2xl border border-slate-200/80 shadow-xl shadow-slate-200/60 p-6 sm:p-8">
          {/* ---------- CREDENTIALS STEP ---------- */}
          {step === "credentials" ? (
            <div className="animate-[fadeIn_0.3s_ease-out]">
              <div className="mb-7">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 mb-4">
                  <Lock className="w-5 h-5 text-[#008744]" />
                </div>
                <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 mb-1.5">
                  Welcome back
                </h2>
                <p className="text-sm text-slate-500">
                  Sign in to continue to your dashboard
                </p>
              </div>

              {error && (
                <div className="p-3 mb-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              <form
                onSubmit={handleCredentialsSubmit}
                className="space-y-4"
                noValidate
              >
                {/* Email */}
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="login-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      autoComplete="username"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                  </div>
                </div>

                {/* Password */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-slate-700"
                    >
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError(null);
                        setNewPassword("");
                        setConfirmPassword("");
                        setStep("forgot-password");
                      }}
                      className="text-xs text-[#008744] hover:text-[#00733a] font-semibold hover:underline cursor-pointer"
                    >
                      Forgot?
                    </button>
                  </div>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      autoComplete="current-password"
                      className="w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded-md hover:bg-slate-100"
                      title={showPassword ? "Hide password" : "Show password"}
                      aria-label={
                        showPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Remember me */}
                <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none w-fit">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded border-slate-300 text-[#008744] focus:ring-[#008744] h-4 w-4 cursor-pointer"
                  />
                  <span>Keep me signed in</span>
                </label>

                {/* Sign In */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-lg shadow-emerald-600/15 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Sign In</span>
                  )}
                </button>
              </form>

              {/* Sign up link */}
              <p className="mt-6 text-center text-xs text-slate-500">
                Don&apos;t have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep("signup");
                  }}
                  className="text-[#008744] font-semibold hover:underline cursor-pointer"
                >
                  Sign up
                </button>
              </p>
            </div>
          ) : step === "forgot-password" ? (
            /* ---------- FORGOT PASSWORD STEP ---------- */
            <div className="animate-[fadeIn_0.3s_ease-out]">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setNewPassword("");
                  setConfirmPassword("");
                  setStep("credentials");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to login
              </button>

              <div className="mb-6">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-amber-50 border border-amber-100 mb-4">
                  <ShieldCheck className="w-5 h-5 text-amber-600" />
                </div>
                <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 mb-1.5">
                  Reset password
                </h2>
                <p className="text-sm text-slate-500">
                  Choose a new password for your account
                </p>
              </div>

              {error && (
                <div className="p-3 mb-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              <form
                onSubmit={handleForgotPasswordSubmit}
                className="space-y-4"
                noValidate
              >
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="forgot-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
                      autoComplete="email"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="new-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    New Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="new-password"
                      type={showNewPassword ? "text" : "password"}
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      autoComplete="new-password"
                      className="w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded-md hover:bg-slate-100"
                    >
                      {showNewPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Confirm New Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      autoComplete="new-password"
                      className="w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowConfirmPassword(!showConfirmPassword)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded-md hover:bg-slate-100"
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-lg shadow-emerald-600/15 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Update Password</span>
                  )}
                </button>
              </form>
            </div>
          ) : step === "signup" ? (
            /* ---------- SIGN UP STEP (Static UI) ---------- */
            <div className="animate-[fadeIn_0.3s_ease-out]">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setStep("credentials");
                }}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back to login
              </button>

              <div className="mb-6">
                <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 mb-4">
                  <UserPlus className="w-5 h-5 text-[#008744]" />
                </div>
                <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 mb-1.5">
                  Create your account
                </h2>
                <p className="text-sm text-slate-500">
                  Sign up to get started with Sameeksha
                </p>
              </div>

              {error && (
                <div className="p-3 mb-5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{error}</span>
                </div>
              )}

              <form
                onSubmit={handleSignupSubmit}
                className="space-y-4"
                noValidate
              >
                {/* Email */}
                <div>
                  <label
                    htmlFor="signup-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <div className="relative group">
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="signup-email"
                      type="email"
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      placeholder="Enter Your Email"
                      autoComplete="email"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                  </div>
                  {/* <p className="text-[11px] text-slate-400 mt-1">
                    Allowed domains: srmtech.com, srmhospital.com,
                    srmuniversity.edu.in, puthiyathalaimurai.com, srmmhs.com
                  </p> */}
                </div>

                {/* Phone Number with 91+ prefix */}
                <div>
                  <label
                    htmlFor="signup-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Phone Number
                  </label>
                  <div className="relative group flex items-stretch rounded-xl border border-slate-200 bg-slate-50/60 focus-within:bg-white focus-within:ring-2 focus-within:ring-[#008744]/15 focus-within:border-[#008744] transition-all overflow-hidden">
                    <span className="inline-flex items-center gap-1 pl-3.5 pr-2.5 text-sm font-semibold text-slate-600 border-r border-slate-200 bg-slate-100/70 select-none">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      +91
                    </span>
                    <input
                      id="signup-phone"
                      type="tel"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={10}
                      value={signupPhone}
                      onChange={(e) =>
                        setSignupPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                      }
                      placeholder="9876543210"
                      autoComplete="tel-national"
                      className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none tracking-wide"
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Enter 10-digit mobile number
                  </p>
                </div>

                {/* Password */}
                <div>
                  <label
                    htmlFor="signup-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="signup-password"
                      type={showSignupPassword ? "text" : "password"}
                      value={signupPassword}
                      onChange={(e) => setSignupPassword(e.target.value)}
                      placeholder="Create a password"
                      autoComplete="new-password"
                      className="w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowSignupPassword(!showSignupPassword)
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded-md hover:bg-slate-100"
                      title={
                        showSignupPassword ? "Hide password" : "Show password"
                      }
                      aria-label={
                        showSignupPassword ? "Hide password" : "Show password"
                      }
                    >
                      {showSignupPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label
                    htmlFor="signup-confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <div className="relative group">
                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors" />
                    <input
                      id="signup-confirm-password"
                      type={showSignupConfirmPassword ? "text" : "password"}
                      value={signupConfirmPassword}
                      onChange={(e) =>
                        setSignupConfirmPassword(e.target.value)
                      }
                      placeholder="Re-enter your password"
                      autoComplete="new-password"
                      className="w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setShowSignupConfirmPassword(
                          !showSignupConfirmPassword
                        )
                      }
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded-md hover:bg-slate-100"
                      title={
                        showSignupConfirmPassword
                          ? "Hide password"
                          : "Show password"
                      }
                      aria-label={
                        showSignupConfirmPassword
                          ? "Hide password"
                          : "Show password"
                      }
                    >
                      {showSignupConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isLoading}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-lg shadow-emerald-600/15 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
                >
                  {isLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <span>Create Account</span>
                  )}
                </button>
              </form>

              <p className="mt-6 text-center text-xs text-slate-500">
                Already have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setError(null);
                    setStep("credentials");
                  }}
                  className="text-[#008744] font-semibold hover:underline cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            </div>
          ) : (
            /* ---------- OTP STEP ---------- */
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
                  Enter the 4-digit code sent to{" "}
                  <span className="font-semibold text-slate-800 break-all">
                    {email}
                  </span>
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
                    onChange={(e) =>
                      setOtp(e.target.value.replace(/\D/g, ""))
                    }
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
                  onClick={() => {
                    setError(null);
                    setStep("credentials");
                  }}
                  className="w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-900 text-sm font-medium transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to login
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
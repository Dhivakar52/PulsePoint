// src/pages/auth/Login/CreateAccount.tsx
import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import srmLogo from "../../../assets/images/srm_login_logo.png";
import loginBg from "../../../assets/images/login_left_img.png";
import { toast } from "sonner";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Mail,
  Lock,
  AlertCircle,
  Loader2,
  Phone,
  UserPlus,
} from "lucide-react";
import {
  ALLOWED_EMAIL_DOMAINS,
  validateAllowedEmail,
} from "@/constants/requestActionConstants";

const SIGNUP_DRAFT_STORAGE_KEY = "easyapprove_signup_draft";
const PENDING_VERIFY_STORAGE_KEY = "easyapprove_pending_verify";

interface SignupLocationState {
  email?: string;
  phone?: string;
}

interface SignupDraft {
  email?: string;
  phone?: string;
}

const readSignupDraft = (): SignupDraft => {
  try {
    const raw = sessionStorage.getItem(SIGNUP_DRAFT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as SignupDraft;
    return typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    return {};
  }
};

export default function CreateAccount() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as SignupLocationState | null) || null;
  const initialDraft = readSignupDraft();

  // Signup state (preserves draft email/phone across refresh & back navigation)
  const [signupEmail, setSignupEmail] = useState(
    () => locationState?.email ?? initialDraft.email ?? ""
  );
  const [signupPhone, setSignupPhone] = useState(
    () => locationState?.phone ?? initialDraft.phone ?? ""
  );
  const [signupPassword, setSignupPassword] = useState("");
  const [signupConfirmPassword, setSignupConfirmPassword] = useState("");
  const [showSignupPassword, setShowSignupPassword] = useState(false);
  const [showSignupConfirmPassword, setShowSignupConfirmPassword] =
    useState(false);

  const [error, setError] = useState<string | null>(null);
  const [isLoading] = useState(false);

  useEffect(() => {
    try {
      sessionStorage.setItem(
        SIGNUP_DRAFT_STORAGE_KEY,
        JSON.stringify({
          email: signupEmail,
          phone: signupPhone,
        })
      );
    } catch {
      // Ignore storage failures
    }
  }, [signupEmail, signupPhone]);

  const navigateToLogin = () => {
    setError(null);
    try {
      sessionStorage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    navigate("/");
  };

  // Static signup submit — domain-restricted validation + verify handoff
  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const emailValidation = validateAllowedEmail(
      signupEmail,
      ALLOWED_EMAIL_DOMAINS
    );
    if (!emailValidation.isValid) {
      setError(emailValidation.error || "Enter a valid email address.");
      return;
    }
    if (signupPhone.length !== 10) {
      setError("Enter a valid 10-digit phone number.");
      return;
    }
    if (!signupPassword) {
      setError("Enter a password.");
      return;
    }
    if (signupPassword !== signupConfirmPassword) {
      setError("Password and confirmation do not match.");
      return;
    }

    const pendingVerification = {
      email: emailValidation.normalizedEmail,
      phone: signupPhone,
      source: "signup" as const,
    };

    try {
      sessionStorage.setItem(
        PENDING_VERIFY_STORAGE_KEY,
        JSON.stringify(pendingVerification)
      );
    } catch {
      // Ignore storage failures
    }

    toast.success("Sign up successful! Please verify your identity.");
    navigate("/verify-account", { state: pendingVerification });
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

      {/* Right Create Account Form Panel matching Reference Screenshot */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-8 lg:p-12 bg-slate-50">
        <div className="w-full max-w-[440px] bg-white rounded-2xl border border-slate-200/80 shadow-xl shadow-slate-200/60 p-6 sm:p-8">
          <div className="animate-[fadeIn_0.3s_ease-out]">
            <button
              type="button"
              onClick={navigateToLogin}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50 cursor-pointer"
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
                    onChange={(e) => {
                      setSignupEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Enter Your Email"
                    autoComplete="email"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                  />
                </div>
              </div>

              {/* Phone Number with +91 prefix */}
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
                    onClick={() => setShowSignupPassword(!showSignupPassword)}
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
                    onChange={(e) => setSignupConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    autoComplete="new-password"
                    className="w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setShowSignupConfirmPassword(!showSignupConfirmPassword)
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
                onClick={navigateToLogin}
                className="text-[#008744] font-semibold hover:underline cursor-pointer"
              >
                Sign in
              </button>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

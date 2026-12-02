import React, { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft, KeyRound, Lock, Mail, ShieldCheck } from "lucide-react";
import type { UserRole } from "@/dataTypes/roles";
import { REQUEST_ACTION } from "@/constants/requestActionConstants";
import {
  generateOtp,
  login,
  updateUserPassword,
  validateOtp,
} from "@/services/servicesApi";
import { useAuthStore } from "@/store/useAuthStore";
import { CheckboxField } from "@/components/FormPrimitives";
import {
  AuthAlert,
  AuthInputField,
  AuthLayout,
  AuthOtpInput,
  AuthPasswordField,
  AuthPrimaryButton,
  AuthSecondaryButton,
  PasswordStrengthChecklist,
} from "./AuthComponents";
import {
  PENDING_VERIFY_STORAGE_KEY,
  establishAuthSession,
  evaluateGenerateOtpResponse,
  evaluateUpdatePasswordResponse,
  evaluateValidateOtpResponse,
  extractApiErrorMessage,
  extractApiMessage,
  isValidEmailFormat,
  useResendCooldown,
  validateOtpCode,
  validatePasswordStrength,
} from "./authHelpers";

interface LoginProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

type AuthMode = "password" | "otp-login" | "forgot-password";
type ForgotStep = "email" | "otp" | "reset";

interface LoginLocationState {
  registrationSuccess?: string;
  email?: string;
}

export default function LoginPage({ setUserRole }: LoginProps) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) || null;

  const [mode, setMode] = useState<AuthMode>("password");

  // Shared email + password login state
  const [email, setEmail] = useState(() => locationState?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // OTP Login state
  const [otpLoginSent, setOtpLoginSent] = useState(false);
  const [otpLoginCode, setOtpLoginCode] = useState("");

  // Forgot Password state
  const [forgotStep, setForgotStep] = useState<ForgotStep>("email");
  const [forgotOtpCode, setForgotOtpCode] = useState("");
  const [forgotOtpVerified, setForgotOtpVerified] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Feedback & loading state
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(
    () => locationState?.registrationSuccess ?? null
  );
  const [isLoading, setIsLoading] = useState(false);
  const requestLockRef = useRef(false);

  const otpLoginCooldown = useResendCooldown();
  const forgotCooldown = useResendCooldown();

  // Clear one-time route state after displaying registration success notice
  useEffect(() => {
    if (locationState?.registrationSuccess) {
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, locationState?.registrationSuccess, navigate]);

  const clearFeedback = () => {
    setError(null);
    setSuccessMessage(null);
  };

  const resetOtpLoginState = () => {
    setOtpLoginSent(false);
    setOtpLoginCode("");
    otpLoginCooldown.resetCooldown();
  };

  const resetForgotPasswordState = () => {
    setForgotStep("email");
    setForgotOtpCode("");
    setForgotOtpVerified(false);
    setNewPassword("");
    setConfirmPassword("");
    setShowNewPassword(false);
    setShowConfirmPassword(false);
    forgotCooldown.resetCooldown();
  };

  const switchMode = (nextMode: AuthMode) => {
    clearFeedback();
    setPassword("");
    setShowPassword(false);
    resetOtpLoginState();
    resetForgotPasswordState();
    setMode(nextMode);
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

  // Option 1: Login with Email + Password
  const handlePasswordLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      const msg = "Enter your email address.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!isValidEmailFormat(normalizedEmail)) {
      const msg = "Enter a valid email address.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (!password) {
      const msg = "Enter your password.";
      setError(msg);
      toast.error(msg);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const response = await login(normalizedEmail, password);

        if (establishAuthSession(response, setAuth, setUserRole)) {
          setPassword("");
          toast.success(
            extractApiMessage(response) || "Login successful"
          );
          navigate("/dashboard", { replace: true });
          return;
        }

        if (response.otpRequired) {
          const verifiedEmail = (response.email || normalizedEmail).trim();
          setEmail(verifiedEmail);
          setPassword("");
          setOtpLoginCode("");
          setOtpLoginSent(true);
          otpLoginCooldown.startCooldown();
          setMode("otp-login");
          try {
            sessionStorage.setItem(
              PENDING_VERIFY_STORAGE_KEY,
              JSON.stringify({ email: verifiedEmail, source: "login" })
            );
          } catch {
            // Ignore storage failures
          }
          const msg = "OTP sent successfully. Enter the code to login.";
          setSuccessMessage(msg);
          toast.success(msg);
          return;
        }

        const msg = extractApiMessage(response) || "Invalid email or password.";
        setError(msg);
        toast.error(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Invalid email or password.");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  // Option 2, Step 1 / Resend: Generate OTP for Login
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

        setEmail(normalizedEmail);
        setOtpLoginSent(true);
        setOtpLoginCode("");
        otpLoginCooldown.startCooldown();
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
    if (!otpLoginSent) {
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

    const otpError = validateOtpCode(otpLoginCode);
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
          otpLoginCode.trim()
        );

        if (establishAuthSession(response, setAuth, setUserRole)) {
          setOtpLoginCode("");
          toast.success(
            extractApiMessage(response) || "Login successful"
          );
          navigate("/dashboard", { replace: true });
          return;
        }

        const msg =
          extractApiMessage(response) || "OTP validation failed. Please try again.";
        setError(msg);
        toast.error(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Invalid or expired OTP.");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  // Forgot Password Step 1 / Resend: Generate OTP
  const sendForgotPasswordOtp = async (isResend = false) => {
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

        setEmail(normalizedEmail);
        setForgotOtpVerified(false);
        setForgotOtpCode("");
        setForgotStep("otp");
        forgotCooldown.startCooldown();
        const msg = isResend
          ? "OTP resent successfully."
          : evaluation.message || "OTP sent to your email address.";
        setSuccessMessage(msg);
        toast.success(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(
          err,
          isResend ? "Unable to resend OTP." : "Unable to generate OTP."
        );
        setError(msg);
        toast.error(msg);
      }
    });
  };

  const handleForgotEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await sendForgotPasswordOtp(false);
  };

  // Forgot Password Step 2: Validate OTP (REQUEST_ACTION.FORGOT_PASSWORD_OTP)
  const handleForgotOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      const msg = "Enter a valid email address.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const otpError = validateOtpCode(forgotOtpCode);
    if (otpError) {
      setError(otpError);
      toast.error(otpError);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const response = await validateOtp(
          REQUEST_ACTION.FORGOT_PASSWORD_OTP,
          normalizedEmail,
          forgotOtpCode.trim()
        );

        const evaluation = evaluateValidateOtpResponse(response);
        if (!evaluation.ok) {
          setError(evaluation.message);
          toast.error(evaluation.message);
          return;
        }

        setForgotOtpVerified(true);
        setForgotOtpCode("");
        setNewPassword("");
        setConfirmPassword("");
        setForgotStep("reset");
        const msg = "OTP verified. Please set your new password.";
        setSuccessMessage(msg);
        toast.success(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Invalid or expired OTP.");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  // Forgot Password Step 3: Reset Password (guarded by forgotOtpVerified)
  const handleForgotResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    clearFeedback();

    if (!forgotOtpVerified) {
      const msg = "Please verify your OTP before resetting the password.";
      setError(msg);
      toast.error(msg);
      setForgotStep("otp");
      return;
    }

    const normalizedEmail = email.trim();
    if (!normalizedEmail || !isValidEmailFormat(normalizedEmail)) {
      const msg = "Enter a valid email address.";
      setError(msg);
      toast.error(msg);
      return;
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      setError(strengthError);
      toast.error(strengthError);
      return;
    }
    if (!confirmPassword) {
      const msg = "Confirm your new password.";
      setError(msg);
      toast.error(msg);
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = "New password and confirmation do not match.";
      setError(msg);
      toast.error(msg);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const response = await updateUserPassword(normalizedEmail, newPassword);
        const evaluation = evaluateUpdatePasswordResponse(response);

        if (!evaluation.ok) {
          setError(evaluation.message);
          toast.error(evaluation.message);
          return;
        }

        setEmail(normalizedEmail);
        setPassword("");
        resetForgotPasswordState();
        setMode("password");
        setError(null);
        setSuccessMessage("Password Updated Successfully. Please sign in.");
        toast.success("Password Updated Successfully");
      } catch (err: unknown) {
        const rawMsg = extractApiErrorMessage(
          err,
          "Unable to update password. Please try again."
        );
        const message = /user not found/i.test(rawMsg)
          ? "No active account was found with this email address."
          : rawMsg;
        setError(message);
        toast.error(message);
      }
    });
  };

  return (
    <AuthLayout>
      {/* ---------- OPTION 1: EMAIL + PASSWORD LOGIN ---------- */}
      {mode === "password" && (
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

          {/* <AuthAlert variant="success" message={successMessage} />
          <AuthAlert variant="error" message={error} /> */}

          <form
            onSubmit={handlePasswordLoginSubmit}
            className="space-y-4"
            noValidate
          >
            <AuthInputField
              id="login-email"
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
              autoComplete="username"
              icon={<Mail className="w-4 h-4" />}
            />

            <AuthPasswordField
              id="login-password"
              label="Password"
              required
              value={password}
              disabled={isLoading}
              onChange={(val) => {
                setPassword(val);
                if (error) setError(null);
              }}
              showPassword={showPassword}
              onToggleShow={() => setShowPassword((prev) => !prev)}
              placeholder="Enter your password"
              autoComplete="current-password"
              labelAction={
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => switchMode("forgot-password")}
                  className="text-xs text-[#008744] hover:text-[#00733a] font-semibold hover:underline cursor-pointer disabled:opacity-50"
                >
                  Forgot Password?
                </button>
              }
            />

            <CheckboxField
              id="remember-me"
              label="Keep me signed in"
              checked={rememberMe}
              disabled={isLoading}
              onChange={setRememberMe}
              className="text-slate-600 w-fit"
            />

            <AuthPrimaryButton isLoading={isLoading} loadingLabel="Signing in...">
              <span>Sign In</span>
            </AuthPrimaryButton>
          </form>

          <div className="relative my-5">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-[11px] uppercase tracking-wider">
              <span className="bg-white px-3 text-slate-400 font-semibold">
                Or continue with
              </span>
            </div>
          </div>

          <AuthSecondaryButton
            disabled={isLoading}
            onClick={() => switchMode("otp-login")}
          >
            <KeyRound className="w-4 h-4 text-[#008744]" />
            <span>Login with OTP</span>
          </AuthSecondaryButton>

          <p className="mt-6 text-center text-xs text-slate-500">
            Don&apos;t have an account?{" "}
            <button
              type="button"
              disabled={isLoading}
              onClick={() => {
                clearFeedback();
                setPassword("");
                navigate("/create-account");
              }}
              className="text-[#008744] font-semibold hover:underline cursor-pointer disabled:opacity-50"
            >
              Sign up
            </button>
          </p>
        </div>
      )}

      {/* ---------- OPTION 2: EMAIL + OTP LOGIN ---------- */}
      {mode === "otp-login" && (
        <div className="animate-[fadeIn_0.3s_ease-out]">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => switchMode("password")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Password Login
          </button>

          <div className="mb-6">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 mb-4">
              <KeyRound className="w-5 h-5 text-[#008744]" />
            </div>
            <h2 className="text-2xl sm:text-[28px] font-bold tracking-tight text-slate-900 mb-1.5">
              Login with OTP
            </h2>
            <p className="text-sm text-slate-500">
              {otpLoginSent ? (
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

          {/* <AuthAlert variant="success" message={successMessage} />
          <AuthAlert variant="error" message={error} /> */}

          <form
            onSubmit={handleOtpLoginSubmit}
            className="space-y-4"
            noValidate
          >
            {!otpLoginSent ? (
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
                      resetOtpLoginState();
                    }}
                    className="text-[#008744] font-semibold hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    Change
                  </button>
                </div>

                <AuthOtpInput
                  id="otp-login-code"
                  value={otpLoginCode}
                  disabled={isLoading}
                  onChange={(val) => {
                    setOtpLoginCode(val);
                    if (error) setError(null);
                  }}
                  cooldown={otpLoginCooldown.cooldown}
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
              onClick={() => switchMode("password")}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Password Login</span>
            </AuthSecondaryButton>
          </form>
        </div>
      )}

      {/* ---------- FORGOT PASSWORD FLOW ---------- */}
      {mode === "forgot-password" && (
        <div className="animate-[fadeIn_0.3s_ease-out]">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => switchMode("password")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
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
              {forgotStep === "email" &&
                "Enter your email address to receive a verification OTP."}
              {forgotStep === "otp" && (
                <>
                  Enter the verification OTP sent to{" "}
                  <span className="font-semibold text-slate-800 break-all">
                    {email.trim()}
                  </span>
                </>
              )}
              {forgotStep === "reset" &&
                "Choose a strong new password for your account."}
            </p>
          </div>

          {/* <AuthAlert variant="success" message={successMessage} />
          <AuthAlert variant="error" message={error} /> */}

          {/* Step 1: Enter Email -> Generate OTP */}
          {forgotStep === "email" && (
            <form
              onSubmit={handleForgotEmailSubmit}
              className="space-y-4"
              noValidate
            >
              <AuthInputField
                id="forgot-email"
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
                loadingLabel="Generating OTP..."
              >
                <span>Generate OTP</span>
              </AuthPrimaryButton>
            </form>
          )}

          {/* Step 2: Validate OTP (Type 45) */}
          {forgotStep === "otp" && (
            <form
              onSubmit={handleForgotOtpSubmit}
              className="space-y-4"
              noValidate
            >
              <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs">
                <span className="text-slate-600 truncate pr-2">
                  {email.trim()}
                </span>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    clearFeedback();
                    resetForgotPasswordState();
                  }}
                  className="text-[#008744] font-semibold hover:underline cursor-pointer shrink-0 disabled:opacity-50"
                >
                  Change
                </button>
              </div>

              <AuthOtpInput
                id="forgot-otp"
                value={forgotOtpCode}
                disabled={isLoading}
                onChange={(val) => {
                  setForgotOtpCode(val);
                  if (error) setError(null);
                }}
                cooldown={forgotCooldown.cooldown}
                onResend={() => void sendForgotPasswordOtp(true)}
                isResending={isLoading}
              />

              <AuthPrimaryButton
                isLoading={isLoading}
                loadingLabel="Validating OTP..."
              >
                <span>Verify OTP</span>
              </AuthPrimaryButton>
            </form>
          )}

          {/* Step 3: Reset Password (only after successful OTP validation) */}
          {forgotStep === "reset" && forgotOtpVerified && (
            <form
              onSubmit={handleForgotResetSubmit}
              className="space-y-4"
              noValidate
            >
              <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-800 flex items-center justify-between">
                <span className="truncate font-medium">{email.trim()}</span>
                <span className="font-semibold text-[#008744] shrink-0 ml-2">
                  OTP Verified
                </span>
              </div>

              <div className="space-y-2">
                <AuthPasswordField
                  id="new-password"
                  label="New Password"
                  required
                  value={newPassword}
                  disabled={isLoading}
                  onChange={(val) => {
                    setNewPassword(val);
                    if (error) setError(null);
                  }}
                  showPassword={showNewPassword}
                  onToggleShow={() => setShowNewPassword((prev) => !prev)}
                  placeholder="Enter new password"
                  autoComplete="new-password"
                />
                <PasswordStrengthChecklist password={newPassword} />
              </div>

              <AuthPasswordField
                id="confirm-password"
                label="Confirm Password"
                required
                value={confirmPassword}
                disabled={isLoading}
                onChange={(val) => {
                  setConfirmPassword(val);
                  if (error) setError(null);
                }}
                showPassword={showConfirmPassword}
                onToggleShow={() => setShowConfirmPassword((prev) => !prev)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
              />

              <AuthPrimaryButton
                isLoading={isLoading}
                loadingLabel="Resetting Password..."
              >
                <span>Reset Password</span>
              </AuthPrimaryButton>
            </form>
          )}
        </div>
      )}
    </AuthLayout>
  );
}

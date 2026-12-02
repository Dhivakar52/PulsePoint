import React, { useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowLeft,
  Briefcase,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import {
  ALLOWED_EMAIL_DOMAINS,
  DEFAULT_SIGNUP_ROLE_ID,
  DEFAULT_TENANT_ID,
  REQUEST_ACTION,
  validateAllowedEmail,
} from "@/constants/requestActionConstants";
import {
  generateOtp,
  saveUser,
  validateOtp,
  type SaveUserModel,
} from "@/services/servicesApi";
import {
  AuthAlert,
  AuthInputField,
  AuthLayout,
  AuthOtpInput,
  AuthPasswordField,
  AuthPhoneField,
  AuthPrimaryButton,
  AuthSecondaryButton,
  PasswordStrengthChecklist,
} from "./AuthComponents";
import {
  SIGNUP_DRAFT_STORAGE_KEY,
  evaluateGenerateOtpResponse,
  evaluateSaveUserResponse,
  evaluateValidateOtpResponse,
  extractApiErrorMessage,
  isValidEmailFormat,
  isValidPhoneNumber,
  useResendCooldown,
  validateOtpCode,
  validatePasswordStrength,
} from "./authHelpers";

interface SignupLocationState {
  email?: string;
  phone?: string;
}

type SignupStep = "details" | "otp";
type FieldErrors = Record<string, string>;

export default function CreateAccount() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as SignupLocationState | null) || null;

  const [step, setStep] = useState<SignupStep>("details");

  // Registration form fields (TenantID and RoleID are never exposed in UI)
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [phoneNo, setPhoneNo] = useState(() => locationState?.phone ?? "");
  const [alternativePhoneNo, setAlternativePhoneNo] = useState("");
  const [email, setEmail] = useState(() => locationState?.email ?? "");
  const [alternativeEmail, setAlternativeEmail] = useState("");
  const [designation, setDesignation] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  // Signup OTP state
  const [otp, setOtp] = useState("");
  const [verifiedEmail, setVerifiedEmail] = useState("");

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const requestLockRef = useRef(false);

  const { cooldown, startCooldown, resetCooldown } = useResendCooldown();

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (error) setError(null);
  };

  const clearSensitiveFields = () => {
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
    setShowConfirmPassword(false);
    setOtp("");
    resetCooldown();
  };

  const navigateToLogin = (successBanner?: string, targetEmail?: string) => {
    clearSensitiveFields();
    setError(null);
    setSuccessMessage(null);
    try {
      sessionStorage.removeItem(SIGNUP_DRAFT_STORAGE_KEY);
    } catch {
      // Ignore storage failures
    }
    navigate("/", {
      replace: Boolean(successBanner),
      state: successBanner
        ? {
          registrationSuccess: successBanner,
          email: targetEmail ?? "",
        }
        : undefined,
    });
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

  const validateRegistrationDetails = (): {
    isValid: boolean;
    normalizedEmail: string;
  } => {
    const errors: FieldErrors = {};

    if (!firstName.trim()) {
      errors.firstName = "First name is required.";
    }
    if (!lastName.trim()) {
      errors.lastName = "Last name is required.";
    }
    if (!phoneNo.trim()) {
      errors.phoneNo = "Phone number is required.";
    } else if (!isValidPhoneNumber(phoneNo)) {
      errors.phoneNo = "Enter a valid 10-digit phone number.";
    }

    const trimmedAltPhone = alternativePhoneNo.trim();
    if (trimmedAltPhone && !isValidPhoneNumber(trimmedAltPhone)) {
      errors.alternativePhoneNo =
        "Enter a valid 10-digit alternative phone number.";
    } else if (trimmedAltPhone && trimmedAltPhone === phoneNo.trim()) {
      errors.alternativePhoneNo =
        "Alternative phone number must differ from primary phone number.";
    }

    const emailValidation = validateAllowedEmail(email, ALLOWED_EMAIL_DOMAINS);
    if (!emailValidation.isValid) {
      errors.email = emailValidation.error || "Enter a valid email address.";
    }

    const trimmedAltEmail = alternativeEmail.trim().toLowerCase();
    if (trimmedAltEmail) {
      if (!isValidEmailFormat(trimmedAltEmail)) {
        errors.alternativeEmail = "Enter a valid alternative email address.";
      } else if (
        emailValidation.normalizedEmail &&
        trimmedAltEmail === emailValidation.normalizedEmail
      ) {
        errors.alternativeEmail =
          "Alternative email must differ from primary email address.";
      }
    }

    if (!designation.trim()) {
      errors.designation = "Designation is required.";
    }

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
      errors.password = strengthError;
    }

    if (!confirmPassword) {
      errors.confirmPassword = "Confirm your password.";
    } else if (password !== confirmPassword) {
      errors.confirmPassword = "Password and confirmation do not match.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      const firstError = Object.values(errors)[0];
      setError(firstError);
      toast.error(firstError);
      return { isValid: false, normalizedEmail: emailValidation.normalizedEmail };
    }

    return { isValid: true, normalizedEmail: emailValidation.normalizedEmail };
  };

  // Step 1: Validate signup details and send Signup OTP
  const handleSendOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const { isValid, normalizedEmail } = validateRegistrationDetails();
    if (!isValid) return;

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
        setVerifiedEmail(normalizedEmail);
        setOtp("");
        setStep("otp");
        startCooldown();
        const msg = `OTP sent to ${normalizedEmail}. Enter the code below to complete signup.`;
        setSuccessMessage(msg);
        toast.success("OTP sent successfully.");
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(
          err,
          "Unable to send OTP. Please try again."
        );
        setError(msg);
        toast.error(msg);
      }
    });
  };

  const handleResendOtp = async () => {
    const targetEmail = (verifiedEmail || email).trim();
    if (!targetEmail) {
      const msg = "Email address is missing. Return to registration details.";
      setError(msg);
      toast.error(msg);
      return;
    }

    setError(null);
    setSuccessMessage(null);

    await runLockedRequest(async () => {
      try {
        const response = await generateOtp(targetEmail);
        const evaluation = evaluateGenerateOtpResponse(response);
        if (!evaluation.ok) {
          setError(evaluation.message);
          toast.error(evaluation.message);
          return;
        }

        setOtp("");
        startCooldown();
        const msg = "OTP resent successfully.";
        setSuccessMessage(msg);
        toast.success(msg);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(err, "Unable to resend OTP.");
        setError(msg);
        toast.error(msg);
      }
    });
  };

  // Step 2: Validate Signup OTP (type = REQUEST_ACTION.SIGNUP_OTP), then save user
  const handleVerifyAndRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    const targetEmail = (verifiedEmail || email).trim().toLowerCase();
    const otpError = validateOtpCode(otp);
    if (otpError) {
      setError(otpError);
      toast.error(otpError);
      return;
    }

    await runLockedRequest(async () => {
      try {
        const otpResponse = await validateOtp(
          REQUEST_ACTION.SIGNUP_OTP,
          targetEmail,
          otp.trim()
        );
        const otpEvaluation = evaluateValidateOtpResponse(otpResponse);
        if (!otpEvaluation.ok) {
          setError(otpEvaluation.message);
          toast.error(otpEvaluation.message);
          return;
        }

        const payload: SaveUserModel = {
          userID: 0,
          tenantID: DEFAULT_TENANT_ID,
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          phoneNo: phoneNo.trim(),
          alternativePhoneNo: alternativePhoneNo.trim(),
          email: targetEmail,
          alternativeEmail: alternativeEmail.trim().toLowerCase(),
          pwdHash: password,
          designation: designation.trim(),
          isUserActive: true,
          roleID: DEFAULT_SIGNUP_ROLE_ID,
          createdBy: 0,
          updatedBy: 0,
        };

        const saveResponse = await saveUser(payload);
        const saveEvaluation = evaluateSaveUserResponse(saveResponse);
        if (!saveEvaluation.ok) {
          setError(saveEvaluation.message);
          toast.error(saveEvaluation.message);
          return;
        }

        const successMsg =
          "Registration successful! Please sign in with your credentials.";
        toast.success(successMsg);
        navigateToLogin(successMsg, targetEmail);
      } catch (err: unknown) {
        const msg = extractApiErrorMessage(
          err,
          "Unable to verify OTP or complete registration."
        );
        setError(msg);
        toast.error(msg);
      }
    });
  };

  return (
    <AuthLayout cardMaxWidthClass="max-w-[540px]">
      {step === "details" ? (
        <div className="animate-[fadeIn_0.3s_ease-out]">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => navigateToLogin()}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-4 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to login
          </button>

          <div className="mb-5">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 mb-3">
              <UserPlus className="w-5 h-5 text-[#008744]" />
            </div>
            <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 mb-1">
              Create your account
            </h2>
            <p className="text-sm text-slate-500">
              Sign up to get started with Sameeksha
            </p>
          </div>

          {/* <AuthAlert variant="success" message={successMessage} />
          <AuthAlert variant="error" message={error} /> */}

          <form
            onSubmit={handleSendOtpSubmit}
            className="space-y-3.5"
            noValidate
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <AuthInputField
                id="signup-first-name"
                label="First Name"
                required
                value={firstName}
                disabled={isLoading}
                onChange={(val) => {
                  setFirstName(val);
                  clearFieldError("firstName");
                }}
                placeholder="Enter first name"
                autoComplete="given-name"
                icon={<User className="w-4 h-4" />}
                error={fieldErrors.firstName}
              />

              <AuthInputField
                id="signup-last-name"
                label="Last Name"
                required
                value={lastName}
                disabled={isLoading}
                onChange={(val) => {
                  setLastName(val);
                  clearFieldError("lastName");
                }}
                placeholder="Enter last name"
                autoComplete="family-name"
                icon={<User className="w-4 h-4" />}
                error={fieldErrors.lastName}
              />
            </div>



            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <AuthInputField
                id="signup-email"
                label="Email Address"
                required
                type="email"
                value={email}
                disabled={isLoading}
                onChange={(val) => {
                  setEmail(val);
                  clearFieldError("email");
                }}
                placeholder="name@srmtech.com"
                autoComplete="email"
                icon={<Mail className="w-4 h-4" />}
                error={fieldErrors.email}
              />

              <AuthInputField
                id="signup-alt-email"
                label="Alternative Email"
                type="email"
                value={alternativeEmail}
                disabled={isLoading}
                onChange={(val) => {
                  setAlternativeEmail(val);
                  clearFieldError("alternativeEmail");
                }}
                placeholder="Optional backup email"
                autoComplete="email"
                icon={<Mail className="w-4 h-4" />}
                error={fieldErrors.alternativeEmail}
              />
            </div>


            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <AuthPhoneField
                id="signup-phone"
                label="Phone Number"
                required
                value={phoneNo}
                disabled={isLoading}
                onChange={(val) => {
                  setPhoneNo(val);
                  clearFieldError("phoneNo");
                }}
                error={fieldErrors.phoneNo}
              />

              <AuthPhoneField
                id="signup-alt-phone"
                label="Alternative Phone Number"
                value={alternativePhoneNo}
                disabled={isLoading}
                onChange={(val) => {
                  setAlternativePhoneNo(val);
                  clearFieldError("alternativePhoneNo");
                }}
                placeholder="Optional 10-digit number"
                error={fieldErrors.alternativePhoneNo}
              />
            </div>

            <AuthInputField
              id="signup-designation"
              label="Designation"
              required
              value={designation}
              disabled={isLoading}
              onChange={(val) => {
                setDesignation(val);
                clearFieldError("designation");
              }}
              placeholder="e.g. Senior Project Engineer"
              autoComplete="organization-title"
              icon={<Briefcase className="w-4 h-4" />}
              error={fieldErrors.designation}
            />

            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <AuthPasswordField
                  id="signup-password"
                  label="Password"
                  required
                  value={password}
                  disabled={isLoading}
                  onChange={(val) => {
                    setPassword(val);
                    clearFieldError("password");
                  }}
                  showPassword={showPassword}
                  onToggleShow={() => setShowPassword((prev) => !prev)}
                  placeholder="Create a password"
                  autoComplete="new-password"
                  error={fieldErrors.password}
                />

                <AuthPasswordField
                  id="signup-confirm-password"
                  label="Confirm Password"
                  required
                  value={confirmPassword}
                  disabled={isLoading}
                  onChange={(val) => {
                    setConfirmPassword(val);
                    clearFieldError("confirmPassword");
                  }}
                  showPassword={showConfirmPassword}
                  onToggleShow={() => setShowConfirmPassword((prev) => !prev)}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                  error={fieldErrors.confirmPassword}
                />
              </div>
              <PasswordStrengthChecklist password={password} />
            </div>

            <div className="pt-1">
              <AuthPrimaryButton
                isLoading={isLoading}
                loadingLabel="Sending OTP..."
              >
                <span>Send OTP</span>
              </AuthPrimaryButton>
            </div>
          </form>

          <p className="mt-5 text-center text-xs text-slate-500">
            Already have an account?{" "}
            <button
              type="button"
              disabled={isLoading}
              onClick={() => navigateToLogin()}
              className="text-[#008744] font-semibold hover:underline cursor-pointer disabled:opacity-50"
            >
              Sign in
            </button>
          </p>
        </div>
      ) : (
        <div className="animate-[fadeIn_0.3s_ease-out]">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              setOtp("");
              setError(null);
              setSuccessMessage(null);
              resetCooldown();
              setStep("details");
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-[#008744] transition mb-5 px-2 py-1 -ml-2 rounded-lg hover:bg-emerald-50 cursor-pointer disabled:opacity-50"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Edit registration details
          </button>

          <div className="mb-6">
            <div className="inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 mb-4">
              <ShieldCheck className="w-5 h-5 text-[#008744]" />
            </div>
            <h2 className="text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 mb-1.5">
              Verify your email
            </h2>
            <p className="text-sm text-slate-500 leading-relaxed">
              Enter the OTP sent to{" "}
              <span className="font-semibold text-slate-800 break-all">
                {verifiedEmail || email.trim()}
              </span>{" "}
              to complete your registration.
            </p>
          </div>

          <AuthAlert variant="success" message={successMessage} />
          <AuthAlert variant="error" message={error} />

          <form
            onSubmit={handleVerifyAndRegisterSubmit}
            className="space-y-4"
            noValidate
          >
            <AuthOtpInput
              id="signup-otp"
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

            <AuthPrimaryButton
              isLoading={isLoading}
              loadingLabel="Verifying & Registering..."
            >
              <span>Verify &amp; Create Account</span>
            </AuthPrimaryButton>

            <AuthSecondaryButton
              disabled={isLoading}
              onClick={() => {
                setOtp("");
                setError(null);
                setSuccessMessage(null);
                resetCooldown();
                setStep("details");
              }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Registration Details</span>
            </AuthSecondaryButton>
          </form>
        </div>
      )}
    </AuthLayout>
  );
}

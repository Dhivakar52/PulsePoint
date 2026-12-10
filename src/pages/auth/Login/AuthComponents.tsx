import React from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Phone,
} from "lucide-react";
import srmLogo from "../../../assets/images/srm_login_logo.png";
import loginBg from "../../../assets/images/login_left_img.png";
import { FieldLabel } from "@/components/FormPrimitives";
import { cn } from "@/lib/utils";
import {
  getPasswordStrengthChecks,
  sanitizeOtpDigits,
  sanitizePhoneDigits,
} from "./authHelpers";

export interface AuthLayoutProps {
  children: React.ReactNode;
  cardMaxWidthClass?: string;
}

export const AuthLayout: React.FC<AuthLayoutProps> = ({
  children,
  cardMaxWidthClass = "max-w-[440px]",
}) => {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-white selection:bg-[#008744] selection:text-white">
      {/* Left Promotional Panel */}
      <div
        className="w-full lg:w-1/2 min-h-[320px] lg:min-h-screen relative p-8 sm:p-12 lg:p-16 flex flex-col justify-between overflow-hidden bg-[#007A3D]"
        style={{
          backgroundImage: `url(${loginBg})`,
          backgroundSize: "cover",
          backgroundPosition: "center",
          backgroundColor: "#007A3D",
        }}
      >
        <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#007A3D]/20 to-[#005c2e]/60 pointer-events-none" />

        <div className="relative z-10 flex items-center gap-3">
          <img
            src={srmLogo}
            alt="SRM GROUP Logo"
            className="h-10 sm:h-12 w-auto object-contain brightness-0 invert"
          />
        </div>

        <div className="relative z-10 my-auto py-8 sm:py-16">
          <h1 className="text-3xl sm:text-4xl lg:text-[40px] font-bold text-white tracking-tight leading-tight mb-4">
            Welcome to PulsePoint <br className="hidden sm:inline" />
          </h1>
          {/* <p className="text-sm sm:text-base text-white/90 leading-relaxed max-w-lg font-normal">
            Discover, manage, and streamline approvals with PulsePoint. <br />
            Submit requests, track approval progress, collaborate with
            approvers, and simplify your organization&apos;s approval workflow
            — all in one place.
          </p> */}
        </div>

        <div className="relative z-10 text-xs text-white/70">
          <span>
            &copy; {new Date().getFullYear()} SRM Technologies. All rights
            reserved.
          </span>
        </div>
      </div>

      {/* Right Authentication Form Panel */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-5 sm:p-8 lg:p-12 bg-slate-50">
        <div
          className={cn(
            "w-full bg-white rounded-2xl border border-slate-200/80 shadow-xl shadow-slate-200/60 p-6 sm:p-8",
            cardMaxWidthClass
          )}
        >
          {children}
        </div>
      </div>
    </div>
  );
};

export interface AuthAlertProps {
  variant: "error" | "success";
  message: string | null;
}

export const AuthAlert: React.FC<AuthAlertProps> = ({ variant, message }) => {
  if (!message) return null;
  const isError = variant === "error";

  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "p-3 mb-5 rounded-xl border text-xs flex items-start gap-2",
        isError
          ? "bg-rose-50 border-rose-200 text-rose-700"
          : "bg-emerald-50 border-emerald-200 text-emerald-800"
      )}
    >
      {isError ? (
        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
      ) : (
        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#008744]" />
      )}
      <span className="leading-relaxed">{message}</span>
    </div>
  );
};

export interface AuthInputFieldProps {
  id: string;
  label: string;
  required?: boolean;
  type?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  readOnly?: boolean;
  icon?: React.ReactNode;
  error?: string;
  hint?: string;
  maxLength?: number;
}

export const AuthInputField: React.FC<AuthInputFieldProps> = ({
  id,
  label,
  required,
  type = "text",
  value,
  onChange,
  placeholder,
  autoComplete,
  disabled,
  readOnly,
  icon,
  error,
  hint,
  maxLength,
}) => {
  return (
    <div>
      <FieldLabel
        htmlFor={id}
        required={required}
        className="text-xs font-semibold text-slate-700 mb-1.5"
      >
        {label}
      </FieldLabel>
      <div className="relative group">
        {icon && (
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 group-focus-within:text-[#008744] transition-colors pointer-events-none">
            {icon}
          </span>
        )}
        <input
          id={id}
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          readOnly={readOnly}
          maxLength={maxLength}
          aria-invalid={Boolean(error)}
          className={cn(
            "w-full py-2.5 pr-3.5 text-sm rounded-xl border bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed",
            icon ? "pl-10" : "pl-3.5",
            readOnly && "bg-slate-100/80 text-slate-600 cursor-default",
            error
              ? "border-rose-300 focus:ring-rose-200 focus:border-rose-500"
              : "border-slate-200 focus:ring-[#008744]/15 focus:border-[#008744]"
          )}
        />
      </div>
      {hint && !error && (
        <p className="text-[11px] text-slate-400 mt-1">{hint}</p>
      )}
      {error && (
        <p className="text-[11px] text-rose-600 mt-1 font-medium">{error}</p>
      )}
    </div>
  );
};

export interface AuthPhoneFieldProps {
  id: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  error?: string;
  hint?: string;
}

export const AuthPhoneField: React.FC<AuthPhoneFieldProps> = ({
  id,
  label,
  required,
  value,
  onChange,
  placeholder = "9876543210",
  autoComplete = "tel-national",
  disabled,
  error,
  hint,
}) => {
  return (
    <div>
      <FieldLabel
        htmlFor={id}
        required={required}
        className="text-xs font-semibold text-slate-700 mb-1.5"
      >
        {label}
      </FieldLabel>
      <div
        className={cn(
          "relative group flex items-stretch rounded-xl border bg-slate-50/60 focus-within:bg-white focus-within:ring-2 transition-all overflow-hidden",
          error
            ? "border-rose-300 focus-within:ring-rose-200 focus-within:border-rose-500"
            : "border-slate-200 focus-within:ring-[#008744]/15 focus-within:border-[#008744]",
          disabled && "opacity-60"
        )}
      >
        <span className="inline-flex items-center gap-1 pl-3 pr-2.5 text-xs sm:text-sm font-semibold text-slate-600 border-r border-slate-200 bg-slate-100/70 select-none">
          <Phone className="w-3.5 h-3.5 text-slate-400" />
          +91
        </span>
        <input
          id={id}
          type="tel"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={10}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(sanitizePhoneDigits(e.target.value))}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          className="flex-1 min-w-0 px-3 py-2.5 text-sm bg-transparent text-slate-900 placeholder:text-slate-400 focus:outline-none tracking-wide disabled:cursor-not-allowed"
        />
      </div>
      {hint && !error && (
        <p className="text-[11px] text-slate-400 mt-1">{hint}</p>
      )}
      {error && (
        <p className="text-[11px] text-rose-600 mt-1 font-medium">{error}</p>
      )}
    </div>
  );
};

export interface AuthPasswordFieldProps {
  id: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  showPassword: boolean;
  onToggleShow: () => void;
  placeholder?: string;
  autoComplete?: string;
  disabled?: boolean;
  error?: string;
  labelAction?: React.ReactNode;
}

export const AuthPasswordField: React.FC<AuthPasswordFieldProps> = ({
  id,
  label,
  required,
  value,
  onChange,
  showPassword,
  onToggleShow,
  placeholder,
  autoComplete,
  disabled,
  error,
  labelAction,
}) => {
  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <FieldLabel
          htmlFor={id}
          required={required}
          className="text-xs font-semibold text-slate-700 mb-0"
        >
          {label}
        </FieldLabel>
        {labelAction}
      </div>
      <div className="relative group">
        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 group-focus-within:text-[#008744] transition-colors pointer-events-none" />
        <input
          id={id}
          type={showPassword ? "text" : "password"}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={Boolean(error)}
          className={cn(
            "w-full pl-10 pr-11 py-2.5 text-sm rounded-xl border bg-slate-50/60 text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 transition-all disabled:opacity-60 disabled:cursor-not-allowed",
            error
              ? "border-rose-300 focus:ring-rose-200 focus:border-rose-500"
              : "border-slate-200 focus:ring-[#008744]/15 focus:border-[#008744]"
          )}
        />
        <button
          type="button"
          onClick={onToggleShow}
          disabled={disabled}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 transition cursor-pointer p-1 rounded-md hover:bg-slate-100 disabled:opacity-50"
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
      {error && (
        <p className="text-[11px] text-rose-600 mt-1 font-medium">{error}</p>
      )}
    </div>
  );
};

export const PasswordStrengthChecklist: React.FC<{ password: string }> = ({
  password,
}) => {
  const checks = getPasswordStrengthChecks(password);
  const rules = [
    { key: "minLength", label: "8+ characters", passed: checks.minLength },
    { key: "upper", label: "Uppercase (A-Z)", passed: checks.hasUppercase },
    { key: "lower", label: "Lowercase (a-z)", passed: checks.hasLowercase },
    { key: "number", label: "Number (0-9)", passed: checks.hasNumber },
    { key: "special", label: "Special (@#$!)", passed: checks.hasSpecial },
  ];

  return (
    <div className="grid grid-cols-3 gap-1.5 pt-1">
      {rules.map((rule) => (
        <div
          key={rule.key}
          className={cn(
            "flex items-center gap-1.5 text-[11px] transition-colors",
            rule.passed ? "text-[#008744] font-medium" : "text-slate-400"
          )}
        >
          <span
            className={cn(
              "inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border shrink-0",
              rule.passed
                ? "bg-emerald-50 border-[#008744] text-[#008744]"
                : "border-slate-300 text-transparent"
            )}
          >
            <Check className="w-2.5 h-2.5" />
          </span>
          <span>{rule.label}</span>
        </div>
      ))}
    </div>
  );
};

export interface AuthOtpInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  cooldown: number;
  onResend: () => void;
  isResending?: boolean;
}

export const AuthOtpInput: React.FC<AuthOtpInputProps> = ({
  id,
  value,
  onChange,
  disabled,
  cooldown,
  onResend,
  isResending,
}) => {
  return (
    <div>
      <FieldLabel
        htmlFor={id}
        required
        className="text-xs font-semibold text-slate-700 mb-2"
      >
        Security Code (OTP)
      </FieldLabel>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={6}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(sanitizeOtpDigits(e.target.value))}
        className="w-full text-center text-2xl sm:text-3xl font-mono tracking-[0.55em] font-bold py-3.5 bg-slate-50/60 focus:bg-white rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-[#008744]/15 focus:border-[#008744] transition-all placeholder:text-slate-300 disabled:opacity-60"
        placeholder="••••••"
        autoComplete="one-time-code"
        autoFocus
      />
      <p className="text-center text-xs text-slate-500 mt-3">
        Didn&apos;t receive the code?{" "}
        <button
          type="button"
          onClick={onResend}
          disabled={disabled || isResending || cooldown > 0}
          className="text-[#008744] font-semibold hover:underline cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed disabled:no-underline"
        >
          {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
        </button>
      </p>
    </div>
  );
};

export interface AuthPrimaryButtonProps {
  type?: "submit" | "button";
  isLoading?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  loadingLabel?: string;
  children: React.ReactNode;
  className?: string;
}

export const AuthPrimaryButton: React.FC<AuthPrimaryButtonProps> = ({
  type = "submit",
  isLoading = false,
  disabled = false,
  onClick,
  loadingLabel,
  children,
  className,
}) => {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || isLoading}
      className={cn(
        "w-full py-2.5 px-4 rounded-xl bg-[#008744] hover:bg-[#00733a] text-white text-sm font-semibold shadow-lg shadow-emerald-600/15 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]",
        className
      )}
    >
      {isLoading ? (
        <>
          <Loader2 className="w-4 h-4 animate-spin" />
          {loadingLabel && <span>{loadingLabel}</span>}
        </>
      ) : (
        children
      )}
    </button>
  );
};

export interface AuthSecondaryButtonProps {
  type?: "button" | "submit";
  disabled?: boolean;
  onClick?: () => void;
  children: React.ReactNode;
  className?: string;
}

export const AuthSecondaryButton: React.FC<AuthSecondaryButtonProps> = ({
  type = "button",
  disabled = false,
  onClick,
  children,
  className,
}) => {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cn(
        "w-full py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 text-sm font-medium transition flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed",
        className
      )}
    >
      {children}
    </button>
  );
};

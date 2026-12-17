import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Lock, Mail } from "lucide-react";
import type { UserRole } from "@/dataTypes/roles";
import { useAuthStore } from "@/store/useAuthStore";
import { CheckboxField } from "@/components/FormPrimitives";
import { loginPulsePoint } from "@/services/servicesApi";
import {
  AuthAlert,
  AuthInputField,
  AuthLayout,
  AuthPasswordField,
  AuthPrimaryButton,
} from "./AuthComponents";
import {
  establishPulsePointSession,
  extractApiErrorMessage,
  isValidEmailFormat,
  resolvePostLoginTarget,
} from "./authHelpers";

const REMEMBERED_EMAIL_STORAGE_KEY = "pulsepoint_remembered_email";

const getRememberedEmail = (): string => {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
};

interface LoginProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

interface LoginLocationState {
  registrationSuccess?: string;
  email?: string;
  from?: {
    pathname?: string;
    search?: string;
  };
}

export default function LoginPage({ setUserRole }: LoginProps) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) || null;

  const [email, setEmail] = useState(
    () => locationState?.email ?? getRememberedEmail()
  );
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(() =>
    Boolean(getRememberedEmail())
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Clear one-time route state after displaying registration success notice
  useEffect(() => {
    if (locationState?.registrationSuccess) {
      toast.success(locationState.registrationSuccess);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, locationState?.registrationSuccess, navigate]);

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (errorMessage) setErrorMessage(null);
  };

  const handlePasswordChange = (value: string) => {
    setPassword(value);
    if (errorMessage) setErrorMessage(null);
  };

  // Login with Email + Password via POST /Token + GET /User/FetchRoleInfo
  const handlePasswordLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      const msg = "Enter your email address.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }
    if (!isValidEmailFormat(normalizedEmail)) {
      const msg = "Enter a valid email address.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }
    if (!password) {
      const msg = "Enter your password.";
      setErrorMessage(msg);
      toast.error(msg);
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      const { tokenResponse, user } = await loginPulsePoint(
        normalizedEmail,
        password
      );

      const sessionCreated = establishPulsePointSession(
        tokenResponse,
        user,
        setAuth,
        setUserRole
      );

      if (!sessionCreated) {
        throw new Error("Unable to establish user session. Please try again.");
      }

      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_STORAGE_KEY, normalizedEmail);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_STORAGE_KEY);
        }
      } catch {
        // Ignore storage errors
      }

      setPassword("");
      toast.success("Login successful");

      const fromPath = locationState?.from?.pathname;
      const fromSearch = locationState?.from?.search ?? "";
      const { roleId, tenantId, modules, userRole } = useAuthStore.getState();
      const targetPath = resolvePostLoginTarget(fromPath, fromSearch, {
        roleId,
        tenantId,
        modules,
        userRole,
      });

      navigate(targetPath, { replace: true });
    } catch (error) {
      const message = extractApiErrorMessage(
        error,
        "Invalid email or password."
      );
      setErrorMessage(message);
      toast.error(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthLayout>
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

        <AuthAlert variant="error" message={errorMessage} />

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
            onChange={handleEmailChange}
            placeholder="you@company.com"
            autoComplete="username"
            disabled={isSubmitting}
            icon={<Mail className="w-4 h-4" />}
          />

          <AuthPasswordField
            id="login-password"
            label="Password"
            required
            value={password}
            onChange={handlePasswordChange}
            showPassword={showPassword}
            onToggleShow={() => setShowPassword((prev) => !prev)}
            placeholder="Enter your password"
            autoComplete="current-password"
            disabled={isSubmitting}
          />

          <CheckboxField
            id="remember-me"
            label="Keep me signed in"
            checked={rememberMe}
            onChange={setRememberMe}
            disabled={isSubmitting}
            className="text-slate-600 w-fit"
          />

          <AuthPrimaryButton
            isLoading={isSubmitting}
            loadingLabel="Signing in..."
          >
            <span>Sign In</span>
          </AuthPrimaryButton>
        </form>

        {/* <p className="mt-6 text-center text-xs text-slate-500">
          Don&apos;t have an account?{" "}
          <button
            type="button"
            onClick={() => {
              setPassword("");
              navigate("/create-account");
            }}
            className="text-[#008744] font-semibold hover:underline cursor-pointer"
          >
            Sign up
          </button>
        </p> */}
      </div>
    </AuthLayout>
  );
}

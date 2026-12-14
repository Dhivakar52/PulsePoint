import React, { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { Lock, Mail } from "lucide-react";
import { USER_ROLES, type UserRole } from "@/dataTypes/roles";
import { USER_ROLE_IDS } from "@/constants/requestActionConstants";
import { useAuthStore } from "@/store/useAuthStore";
import { CheckboxField } from "@/components/FormPrimitives";
import {
  AuthInputField,
  AuthLayout,
  AuthPasswordField,
  AuthPrimaryButton,
} from "./AuthComponents";
import {
  clearAuthFlowStorage,
  isValidEmailFormat,
} from "./authHelpers";

// Temporary hardcoded credentials for development/testing purposes only.
// Do not treat as production authentication.
const TEMP_ADMIN_EMAIL = "admin@gmail.com";
const TEMP_ADMIN_PASSWORD = "123";

interface LoginProps {
  setUserRole?: React.Dispatch<React.SetStateAction<UserRole | null | undefined>>;
}

interface LoginLocationState {
  registrationSuccess?: string;
  email?: string;
}

export default function LoginPage({ setUserRole }: LoginProps) {
  const setAuth = useAuthStore((state) => state.setAuth);
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = (location.state as LoginLocationState | null) || null;

  const [email, setEmail] = useState(() => locationState?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  // Clear one-time route state after displaying registration success notice
  useEffect(() => {
    if (locationState?.registrationSuccess) {
      toast.success(locationState.registrationSuccess);
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.pathname, locationState?.registrationSuccess, navigate]);

  // Login with Email + Password
  const handlePasswordLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const normalizedEmail = email.trim();
    if (!normalizedEmail) {
      toast.error("Enter your email address.");
      return;
    }
    if (!isValidEmailFormat(normalizedEmail)) {
      toast.error("Enter a valid email address.");
      return;
    }
    if (!password) {
      toast.error("Enter your password.");
      return;
    }

    if (
      normalizedEmail.toLowerCase() !== TEMP_ADMIN_EMAIL ||
      password !== TEMP_ADMIN_PASSWORD
    ) {
      toast.error("Invalid email or password.");
      return;
    }

    setAuth({
      token: "temp-dev-admin-token",
      refreshToken: null,
      role: USER_ROLES.ADMIN,
      userId: null,
      tenantId: null,
      roleId: USER_ROLE_IDS.ADMIN,
      roleName: "Admin",
      email: TEMP_ADMIN_EMAIL,
      name: "Admin",
    });

    if (setUserRole) {
      setUserRole(USER_ROLES.ADMIN);
    }

    clearAuthFlowStorage();
    setPassword("");
    toast.success("Login successful");
    navigate("/dashboard", { replace: true });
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
            onChange={setEmail}
            placeholder="you@company.com"
            autoComplete="username"
            icon={<Mail className="w-4 h-4" />}
          />

          <AuthPasswordField
            id="login-password"
            label="Password"
            required
            value={password}
            onChange={setPassword}
            showPassword={showPassword}
            onToggleShow={() => setShowPassword((prev) => !prev)}
            placeholder="Enter your password"
            autoComplete="current-password"
          />

          <CheckboxField
            id="remember-me"
            label="Keep me signed in"
            checked={rememberMe}
            onChange={setRememberMe}
            className="text-slate-600 w-fit"
          />

          <AuthPrimaryButton>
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

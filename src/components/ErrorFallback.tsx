import React from "react";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";
import { useAuthStore } from "@/store/useAuthStore";

export interface FallbackProps {
  error?: unknown;
  resetErrorBoundary: (...args: unknown[]) => void;
}

export const ErrorFallback: React.FC<FallbackProps> = ({ resetErrorBoundary }) => {
  const handleGoHome = () => {
    // Reset boundary state before navigating
    resetErrorBoundary();

    // Navigate to existing home/login flow appropriately based on authentication
    const hasAuth = useAuthStore.getState().isAuthenticated || Boolean(useAuthStore.getState().userRole);
    const destination = hasAuth ? "/home" : "/";
    window.location.assign(destination);
  };

  return (
    <div className="min-h-[400px] flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-md bg-white rounded-2xl border border-gray-200/80 shadow-xl overflow-hidden transition-all duration-300">
        <div className="p-6 sm:p-8 text-center space-y-5">
          {/* Error Icon */}
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 border border-red-100 text-red-600 shadow-xs">
            <AlertTriangle className="h-7 w-7" aria-hidden="true" />
          </div>

          {/* Heading and Helpful Description without exposing technical details */}
          <div className="space-y-2">
            <h2 className="text-xl font-bold tracking-tight text-gray-900">
              Something went wrong!
            </h2>
            <p className="text-sm text-gray-500 leading-relaxed">
              We encountered an unexpected error while loading this page. Please try again or return to the home page.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={resetErrorBoundary}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#08805e] hover:bg-[#06664b] active:bg-[#05553e] rounded-lg shadow-sm transition-all duration-150 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              Try Again
            </button>
            <button
              type="button"
              onClick={handleGoHome}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-gray-700 bg-white hover:bg-gray-50 active:bg-gray-100 border border-gray-300 rounded-lg shadow-sm transition-all duration-150 cursor-pointer"
            >
              <Home className="h-4 w-4" />
              Go Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ErrorFallback;

import React from "react";
import { LoaderCircle } from "lucide-react";
import layoutLogo from "@/assets/images/layout_logo.png";
import srmLoginLogo from "@/assets/images/srm_login_logo.png";
import { cn } from "@/lib/utils";

export interface FullPageLoaderProps {
  message?: string;
  subtitle?: string;
  className?: string;
}

/**
 * Reusable full-viewport loader displayed during initial application bootstrap,
 * authentication checks, and initial route loading.
 */
export const FullPageLoader: React.FC<FullPageLoaderProps> = ({
  message = "Loading Survey Application...",
  subtitle = "Please wait while we prepare everything for you.",
  className,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "survey-fullpage-loader fixed inset-0 z-[70] flex h-[100vh] w-[100vw] min-h-[100dvh] flex-col items-center justify-center px-6 py-8 select-none",
        className
      )}
    >
      <style>{`
        .survey-fullpage-loader {
          background-color: var(--bg-page, #F8FAFC);
          color: var(--text-main, #0F172A);
          animation: survey-loader-fade-in 0.24s ease-out both;
        }
        .survey-loader-subtitle {
          color: var(--text-muted, #64748B);
        }
        .survey-loader-logo-light {
          display: block;
        }
        .survey-loader-logo-dark {
          display: none;
        }
        .survey-loader-ring {
          color: var(--color-primary, #08805e);
          animation: survey-loader-rotate 0.9s linear infinite;
        }
        @media (prefers-color-scheme: dark) {
          .survey-fullpage-loader {
            background-color: var(--navy-950, #070D1E);
            color: #F8FAFC;
          }
          .survey-loader-subtitle {
            color: #94A3B8;
          }
          .survey-loader-logo-light {
            display: none;
          }
          .survey-loader-logo-dark {
            display: block;
          }
        }
        .dark .survey-fullpage-loader {
          background-color: var(--navy-950, #070D1E);
          color: #F8FAFC;
        }
        .dark .survey-loader-subtitle {
          color: #94A3B8;
        }
        .dark .survey-loader-logo-light {
          display: none;
        }
        .dark .survey-loader-logo-dark {
          display: block;
        }
        @keyframes survey-loader-fade-in {
          from {
            opacity: 0;
          }
          to {
            opacity: 1;
          }
        }
        @keyframes survey-loader-rotate {
          from {
            transform: rotate(0deg);
          }
          to {
            transform: rotate(360deg);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .survey-fullpage-loader {
            animation: none;
          }
          .survey-loader-ring {
            animation-duration: 2s;
          }
        }
      `}</style>

      <div className="flex w-full max-w-md flex-col items-center text-center">
        {/* Existing Application Logo (light and dark variants) */}
        <img
          src={layoutLogo}
          alt="Survey Application Logo"
          className="survey-loader-logo-light mb-6 h-12 sm:h-14 w-auto max-w-[190px] sm:max-w-[220px] object-contain"
        />
        <img
          src={srmLoginLogo}
          alt="Survey Application Logo"
          className="survey-loader-logo-dark mb-6 h-12 sm:h-14 w-auto max-w-[190px] sm:max-w-[220px] object-contain"
        />

        {/* Animated Circular Ring Loader */}
        <div className="mb-5 flex items-center justify-center">
          <LoaderCircle
            className="survey-loader-ring h-9 w-9 sm:h-10 sm:w-10"
            strokeWidth={2.25}
            aria-hidden="true"
          />
        </div>

        {/* Primary & Subtle Secondary Loading Copy */}
        <h1 className="text-base sm:text-lg font-semibold tracking-tight leading-snug">
          {message}
        </h1>
        <p className="survey-loader-subtitle mt-1.5 text-xs sm:text-sm font-normal leading-relaxed">
          {subtitle}
        </p>
      </div>
    </div>
  );
};

export default FullPageLoader;

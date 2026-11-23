import React from 'react';

export interface PageLoaderProps {
  message?: string;
  subtitle?: string;
  className?: string;
  fullScreen?: boolean;
}

const BRAND = '#08805e';

/**
 * Easy Approve loader: a spinning ring around a ticket whose lines
 * keep shimmering, so it clearly reads as "loading".
 */
export const PageLoader: React.FC<PageLoaderProps> = ({
  message = 'Loading your requests',
  subtitle = 'Getting tickets and approvals ready',
  className = '',
  fullScreen = false,
}) => {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center p-8 ${fullScreen
          ? 'fixed inset-0 z-50 bg-slate-50/90 backdrop-blur-xs'
          : 'min-h-[50vh] w-full flex-1'
        } ${className}`}
    >
      <style>{`
        @keyframes ea-spin { to { transform: rotate(360deg); } }
        @keyframes ea-shimmer {
          0%, 100% { opacity: .35; }
          50%      { opacity: 1; }
        }
        .ea-spin { transform-origin: 50px 50px; animation: ea-spin 1.1s linear infinite; }
        .ea-shimmer { animation: ea-shimmer 1.4s ease-in-out infinite; }
        @media (prefers-reduced-motion: reduce) {
          .ea-spin { animation-duration: 3s; }
          .ea-shimmer { animation: none; }
        }
      `}</style>

      <div className="flex flex-col items-center text-center space-y-5">
        <svg
          className="h-20 w-20"
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          {/* Track */}
          <circle cx="50" cy="50" r="44" stroke={BRAND} strokeOpacity=".15" strokeWidth="5" />

          {/* Spinning arc */}
          <circle
            className="ea-spin"
            cx="50"
            cy="50"
            r="44"
            stroke={BRAND}
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray="70 207"
          />

          {/* Ticket in the centre */}
          <path
            d="M32 34a3 3 0 0 1 3-3h30a3 3 0 0 1 3 3v8a4 4 0 0 0 0 8v16a3 3 0 0 1-3 3H35a3 3 0 0 1-3-3V50a4 4 0 0 0 0-8v-8Z"
            fill="white"
            stroke={BRAND}
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <rect className="ea-shimmer" x="39" y="38" width="14" height="3.5" rx="1.75" fill={BRAND} />
          <rect className="ea-shimmer" style={{ animationDelay: '.2s' }} x="39" y="46" width="22" height="3" rx="1.5" fill="#cbd5e1" />
          <rect className="ea-shimmer" style={{ animationDelay: '.4s' }} x="39" y="53" width="18" height="3" rx="1.5" fill="#cbd5e1" />
        </svg>

        <div className="space-y-1">
          <h3 className="text-base sm:text-lg font-semibold text-gray-800 tracking-tight">
            {message}
          </h3>
          <p className="text-xs sm:text-sm text-gray-500 font-medium">{subtitle}</p>
        </div>
      </div>
    </div>
  );
};

export default PageLoader;
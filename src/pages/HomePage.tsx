import React from 'react';
import { Link } from 'react-router-dom';
import { Bell, IdCard, PlusCircle } from 'lucide-react';

const HomePage: React.FC = () => {
  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      <div>
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
          Dashboard
        </h2>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
          Quick access to active EasyApprove modules.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <Link
          to="/create-request"
          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-300 hover:shadow-sm transition"
        >
          <div className="rounded-lg bg-emerald-50 p-2 text-[#08805e]">
            <PlusCircle className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Create Request</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Submit a new approval request.
            </p>
          </div>
        </Link>

        <Link
          to="/notifications"
          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-300 hover:shadow-sm transition"
        >
          <div className="rounded-lg bg-blue-50 p-2 text-blue-700">
            <Bell className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              View chronological activity logs and alerts.
            </p>
          </div>
        </Link>

        <Link
          to="/profile-card"
          className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-xs hover:border-emerald-300 hover:shadow-sm transition"
        >
          <div className="rounded-lg bg-slate-100 p-2 text-slate-700">
            <IdCard className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Profile Card</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Inspect your role and account details.
            </p>
          </div>
        </Link>
      </div>
    </div>
  );
};

export default HomePage;

import { Link } from 'react-router-dom';
import { PlusCircle } from 'lucide-react';

const NominationPage = () => {
  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            My Requests
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Track and manage your submitted requests.
          </p>
        </div>
        <Link
          to="/create-request"
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#08805e] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066a4e] transition"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Create Request</span>
        </Link>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        The request list module is currently unavailable. Use Create Request to submit a new request.
      </div>
    </div>
  );
};

export default NominationPage;

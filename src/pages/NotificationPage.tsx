import NotificationTable from "../components/NotificationComponent/NotificationTable";

const NotificationPage = () => {
  return (
    <div className="p-3.5 sm:p-5 md:p-6 space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900">
            Notifications &amp; Audit Alerts
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Chronological activity logs and workflow status updates.
          </p>
        </div>
      </div>

      <NotificationTable />
    </div>
  );
};

export default NotificationPage;
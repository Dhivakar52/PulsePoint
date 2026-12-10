import UsersTable from "@/components/Users/UsersTable";

export default function UsersPage() {
  return (
    <div className="p-3.5 sm:p-5 md:p-6">
      <div className="space-y-5">
        <UsersTable />
      </div>
    </div>
  );
}

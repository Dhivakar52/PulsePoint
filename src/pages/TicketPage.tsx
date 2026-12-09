import TicketTable from '@/components/Ticket/TicketTable';

export default function TicketPage() {
  return (
    <div className="p-3.5 sm:p-5 md:p-6">
      <div className="space-y-5">
        <TicketTable />
      </div>
    </div>
  );
}

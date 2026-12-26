import { TechnicianHistoryView } from "@/features/technician/components/technician-history-view";

export default function TechnicianHistoryPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Lịch sử công việc</h1>
      <TechnicianHistoryView />
    </div>
  );
}

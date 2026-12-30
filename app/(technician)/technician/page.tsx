import { TechnicianDashboardView } from "@/features/technician/components/technician-dashboard-view";

export default function TechnicianDashboardPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Công việc của tôi</h1>
      <TechnicianDashboardView />
    </div>
  );
}

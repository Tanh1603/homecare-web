import { TechnicianNotificationsView } from "@/features/technician/components/technician-notifications-view";

export default function TechnicianNotificationsPage() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Thông báo</h1>
      <TechnicianNotificationsView />
    </div>
  );
}

import { TechnicianScheduleView } from "@/features/technician/components/technician-schedule-view";

export default function TechnicianSchedulePage() {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Lịch làm việc</h1>
      <TechnicianScheduleView />
    </div>
  );
}

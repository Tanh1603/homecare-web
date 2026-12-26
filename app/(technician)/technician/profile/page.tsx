import { requireTechnician } from "@/shared/auth/guards";
import { TechnicianProfileView } from "@/features/technician/components/technician-profile-view";

export default async function TechnicianProfilePage() {
  const auth = await requireTechnician("/technician/profile");
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold tracking-tight">Hồ sơ kỹ thuật viên</h1>
      <TechnicianProfileView email={auth.email} />
    </div>
  );
}

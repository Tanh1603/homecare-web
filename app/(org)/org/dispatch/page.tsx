import { OrgDispatchWorkspace } from "@/features/org-ops/components/org-dispatch-workspace";
import { todayVnIso } from "@/features/org-ops/lib/dispatch-board";
import { requireOrgContext } from "@/shared/auth/guards";
import { PageHeader } from "@/shared/ui/page-header";
import { redirect } from "next/navigation";

export default async function OrgDispatchPage() {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Điều phối công việc"
        description="Theo dõi hàng đợi chờ phân công và lịch làm việc theo khung giờ của đội ngũ kỹ thuật viên."
      />
      <OrgDispatchWorkspace
        organizationId={ctx.activeOrganization.organizationId}
        initialDate={todayVnIso()}
      />
    </div>
  );
}

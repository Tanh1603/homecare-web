import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgWorkforceWorkspace } from "@/features/org-ops/components/org-workforce-workspace";
import { PageHeader } from "@/shared/ui/page-header";

const MANAGE_ROLES = new Set(["ORG_OWNER", "ORG_ADMIN", "OWNER", "MANAGER"]);

export default async function OrgWorkforcePage({
  searchParams,
}: {
  searchParams: Promise<{ techId?: string; page?: string }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const sp = await searchParams;
  const selectedTechId = sp.techId?.trim() || null;
  const page = Math.max(1, Number(sp.page) || 1);
  const orgId = ctx.activeOrganization.organizationId;
  const canManage = MANAGE_ROLES.has(ctx.activeOrganization.role);

  const rosterPage = await orgOpsApi.listTechniciansPage(orgId, page, 20, true);
  const initialSelectedTechnician = selectedTechId
    ? rosterPage.items.find((technician) => technician.id === selectedTechId) ??
      await orgOpsApi.findTechnicianById(orgId, selectedTechId)
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhân sự & Lịch làm việc"
        description="Quản lý đội ngũ kỹ thuật viên, cấu hình lịch tuần từng người và theo dõi lịch trực toàn đội tập trung."
      />
      <OrgWorkforceWorkspace
        organizationId={orgId}
        selectedTechId={selectedTechId}
        initialSelectedTechnician={initialSelectedTechnician}
        canManage={canManage}
        rosterTechnicians={rosterPage.items}
      />
    </div>
  );
}

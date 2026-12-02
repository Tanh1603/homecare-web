import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgWorkforceWorkspace } from "@/features/org-ops/components/org-workforce-workspace";
import { PageHeader } from "@/shared/ui/page-header";

const MANAGE_ROLES = new Set(["ORG_OWNER", "ORG_ADMIN", "OWNER", "MANAGER"]);

export default async function OrgWorkforcePage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; techId?: string; page?: string }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const sp = await searchParams;
  const activeView = sp.view === "calendar" ? "calendar" : "roster";
  const selectedTechId = sp.techId?.trim() || null;
  const page = Math.max(1, Number(sp.page) || 1);
  const orgId = ctx.activeOrganization.organizationId;
  const canManage = MANAGE_ROLES.has(ctx.activeOrganization.role);

  const [rosterPage, calendarList] = await Promise.all([
    orgOpsApi.listTechniciansPage(orgId, page, 20, true),
    orgOpsApi.listTechniciansPage(orgId, 1, 100, false),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Nhân sự & Lịch làm việc"
        description="Quản lý đội ngũ kỹ thuật viên, cấu hình lịch tuần từng người và theo dõi lịch trực toàn đội tập trung."
      />
      <OrgWorkforceWorkspace
        organizationId={orgId}
        activeView={activeView}
        selectedTechId={selectedTechId}
        canManage={canManage}
        rosterTechnicians={rosterPage.items}
        rosterPagination={rosterPage.pagination}
        calendarTechnicians={calendarList.items}
      />
    </div>
  );
}

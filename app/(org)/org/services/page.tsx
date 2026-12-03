import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgServicesPanel } from "@/features/org-ops/components/org-services-panel";
import { PageHeader } from "@/shared/ui/page-header";
import { ServerPagination } from "@/shared/ui/server-pagination";

export default async function OrgServicesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; tab?: string }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const orgId = ctx.activeOrganization.organizationId;
  const servicesPage = await orgOpsApi.listServicesPage(orgId, page, 20);

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Danh mục dịch vụ & Năng lực"
        description="Quản lý dịch vụ, phạm vi phục vụ và trạng thái chứng chỉ chuyên môn ngay trên cùng một trang."
      />
      <OrgServicesPanel
        organizationId={orgId}
        initialServices={servicesPage.items}
        initialOpenCapabilities={sp.tab === "qualifications"}
      />
      <ServerPagination
        page={servicesPage.pagination.page}
        totalPages={servicesPage.pagination.totalPages}
        totalItems={servicesPage.pagination.totalItems}
        basePath="/org/services"
      />
    </div>
  );
}

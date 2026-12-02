import Link from "next/link";
import { redirect } from "next/navigation";
import { Award, Wrench } from "lucide-react";
import { requireOrgContext } from "@/shared/auth/guards";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgServicesPanel } from "@/features/org-ops/components/org-services-panel";
import { OrgQualificationsPanel } from "@/features/org-ops/components/org-qualifications-panel";
import { PageHeader } from "@/shared/ui/page-header";
import { ServerPagination } from "@/shared/ui/server-pagination";
import { cn } from "@/shared/lib/utils";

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
  const tab = sp.tab === "qualifications" ? "qualifications" : "offerings";
  const page = Math.max(1, Number(sp.page) || 1);
  const orgId = ctx.activeOrganization.organizationId;
  const servicesPage =
    tab === "offerings"
      ? await orgOpsApi.listServicesPage(orgId, page, 20)
      : null;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Danh mục dịch vụ & Năng lực"
        description="Quản lý dịch vụ sửa chữa/bảo dưỡng, phạm vi phủ sóng và chứng chỉ chuyên môn bắt buộc của tổ chức."
      />

      <nav
        aria-label="Phân hệ dịch vụ và năng lực"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <Link
          href="/org/services?tab=offerings"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            tab === "offerings"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <Wrench className="h-3.5 w-3.5" />
          Dịch vụ cung cấp
        </Link>
        <Link
          href="/org/services?tab=qualifications"
          className={cn(
            "inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            tab === "qualifications"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <Award className="h-3.5 w-3.5" />
          Chứng chỉ năng lực
        </Link>
      </nav>

      {tab === "offerings" && servicesPage ? (
        <>
          <OrgServicesPanel
            organizationId={orgId}
            initialServices={servicesPage.items}
          />
          <ServerPagination
            page={servicesPage.pagination.page}
            totalPages={servicesPage.pagination.totalPages}
            totalItems={servicesPage.pagination.totalItems}
            basePath="/org/services"
            searchParams={{ tab: "offerings" }}
          />
        </>
      ) : (
        <OrgQualificationsPanel organizationId={orgId} />
      )}
    </div>
  );
}

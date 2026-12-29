import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";
import { OrgDisputesPanel } from "@/features/disputes/components/org-disputes-panel";
import { PageHeader } from "@/shared/ui/page-header";

export default async function OrgDisputesPage() {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Khiếu nại & Tranh chấp"
        description="Theo dõi hồ sơ khiếu nại từ khách hàng, thời hạn phản hồi SLA và gửi giải trình trực tiếp tới quản trị viên."
      />
      <OrgDisputesPanel organizationId={ctx.activeOrganization.organizationId} />
    </div>
  );
}

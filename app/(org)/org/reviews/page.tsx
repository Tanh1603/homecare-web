import { redirect } from "next/navigation";
import { requireOrgContext } from "@/shared/auth/guards";
import { OrgReviewsPanel } from "@/features/reviews/components/org-reviews-panel";
import { PageHeader } from "@/shared/ui/page-header";

export default async function OrgReviewsPage() {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const orgType = ctx.activeOrganization.type;
  const supportsServices = orgType !== "COMMERCE";
  const supportsCommerce = orgType === "COMMERCE" || orgType === "BOTH";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Đánh giá khách hàng"
        description="Theo dõi điểm đánh giá công khai và phản hồi từ khách hàng cho dịch vụ và sản phẩm của tổ chức."
      />
      <OrgReviewsPanel
        organizationId={ctx.activeOrganization.organizationId}
        supportsServices={supportsServices}
        supportsCommerce={supportsCommerce}
      />
    </div>
  );
}

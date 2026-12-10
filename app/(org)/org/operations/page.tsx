import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgOperationsWorkspace } from "@/features/org-ops/components/org-operations-workspace";
import { requireOrgContext } from "@/shared/auth/guards";
import { PageHeader } from "@/shared/ui/page-header";
import { redirect } from "next/navigation";

export default async function OrgOperationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED")
    redirect("/org/status");
  const sp = await searchParams;
  const orgId = ctx.activeOrganization.organizationId;

  let selected = sp.selected?.trim() ?? "";
  if (selected) {
    if (!selected.startsWith("request:") && !selected.startsWith("booking:")) {
      selected = `${sp.tab === "bookings" ? "booking" : "request"}:${selected}`;
    }
    const appointmentQuery = sp.appointment
      ? `?appointment=${encodeURIComponent(sp.appointment)}`
      : "";
    redirect(`/org/operations/${encodeURIComponent(selected)}${appointmentQuery}`);
  }

  const page =
    Number.isSafeInteger(Number(sp.page)) && Number(sp.page) > 0
      ? Number(sp.page)
      : 1;
  const queue =
    sp.queue === "active" || sp.queue === "history" ? sp.queue : "all";
  let result;
  let error: string | null = null;
  try {
    result = await orgOpsApi.listOperationCases(orgId, {
      page,
      size: 20,
      search: sp.search,
      status: sp.status,
      purpose: sp.purpose,
      queue,
    });
  } catch {
    error = "Dữ liệu dịch vụ tạm thời không khả dụng. Vui lòng thử lại.";
  }

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Vận hành dịch vụ"
        description="Theo dõi hồ sơ từ tiếp nhận đến hoàn thành; chọn mã hồ sơ hoặc badge trạng thái để mở trang xử lý chi tiết."
      />
      <OrgOperationsWorkspace
        organizationId={orgId}
        items={result?.items ?? []}
        pagination={
          result?.pagination ?? { page, size: 20, totalItems: 0, totalPages: 0 }
        }
        error={error}
      />
    </div>
  );
}

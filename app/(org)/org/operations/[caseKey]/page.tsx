import Link from "next/link";
import { redirect } from "next/navigation";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgOperationCaseDetailPage } from "@/features/org-ops/components/org-operation-case-detail-page";
import { requireOrgContext } from "@/shared/auth/guards";
import { Button } from "@/shared/ui/button";
import { PageHeader } from "@/shared/ui/page-header";

export default async function OrgOperationCasePage({
  params,
  searchParams,
}: {
  params: Promise<{ caseKey: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") {
    redirect("/org/status");
  }

  const { caseKey: rawCaseKey } = await params;
  const sp = await searchParams;
  const orgId = ctx.activeOrganization.organizationId;
  const decodedKey = decodeURIComponent(rawCaseKey).trim();
  const normalizedKey =
    decodedKey.startsWith("request:") || decodedKey.startsWith("booking:")
      ? decodedKey
      : `request:${decodedKey}`;

  let error: string | null = null;
  let selectedCase = null;
  try {
    const result = await orgOpsApi.listOperationCases(orgId, {
      page: 1,
      size: 20,
      queue: "all",
    });
    selectedCase =
      result.cases.find(
        (c) =>
          c.key === normalizedKey ||
          c.bookings.some((b) => `booking:${b.id}` === normalizedKey)
      ) ?? null;
  } catch {
    error = "Dữ liệu hồ sơ tạm thời không khả dụng. Vui lòng thử lại.";
  }

  const selectedBookingId =
    sp.appointment ??
    (normalizedKey.startsWith("booking:") ? normalizedKey.slice(8) : null);

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader
        title="Chi tiết hồ sơ dịch vụ"
        description="Xử lý tiếp nhận, báo giá, điều phối kỹ thuật viên, thanh toán và lịch hẹn trong cùng một trang."
      />
      {error ? (
        <div role="alert" className="space-y-3 rounded-lg border border-destructive p-4">
          <p>{error}</p>
          <Button asChild variant="outline">
            <Link href="/org/operations">Quay lại danh sách hồ sơ</Link>
          </Button>
        </div>
      ) : !selectedCase ? (
        <div role="alert" className="space-y-3 rounded-lg border border-border p-6">
          <p className="font-medium text-foreground">
            Hồ sơ không còn tồn tại hoặc bạn không có quyền truy cập.
          </p>
          <Button asChild variant="outline">
            <Link href="/org/operations">Quay lại danh sách hồ sơ</Link>
          </Button>
        </div>
      ) : (
        <OrgOperationCaseDetailPage
          organizationId={orgId}
          serviceCase={selectedCase}
          selectedBookingId={selectedBookingId}
        />
      )}
    </div>
  );
}

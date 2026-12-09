import Link from "next/link";
import { redirect } from "next/navigation";
import { orgOpsApi, type OperationCaseLookupResult } from "@/features/org-ops/api/org-ops.adapter";
import { OrgOperationCaseDetailPage } from "@/features/org-ops/components/org-operation-case-detail-page";
import { resolveSafeOperationsReturnHref } from "@/features/org-ops/lib/operation-cases";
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
  const returnHref = resolveSafeOperationsReturnHref(sp.returnTo);

  let error: string | null = null;
  let lookup: OperationCaseLookupResult | null = null;
  try {
    lookup = await orgOpsApi.getOperationCase(orgId, normalizedKey);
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
        <div role="alert" className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5">
          <p className="text-sm font-medium text-destructive">{error}</p>
          <Button asChild variant="outline">
            <Link href={returnHref}>Quay lại danh sách hồ sơ</Link>
          </Button>
        </div>
      ) : lookup?.status === "forbidden" ? (
        <div role="alert" className="space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-5">
          <p className="text-sm font-medium text-foreground">
            Tổ chức hiện tại không có quyền truy cập hồ sơ dịch vụ này.
          </p>
          <Button asChild variant="outline">
            <Link href={returnHref}>Quay lại danh sách hồ sơ</Link>
          </Button>
        </div>
      ) : lookup?.status !== "found" ? (
        <div role="alert" className="space-y-3 rounded-xl border border-border bg-card p-6">
          <p className="text-sm font-medium text-foreground">
            Hồ sơ dịch vụ không tồn tại hoặc đã bị xóa khỏi hệ thống.
          </p>
          <Button asChild variant="outline">
            <Link href={returnHref}>Quay lại danh sách hồ sơ</Link>
          </Button>
        </div>
      ) : (
        <OrgOperationCaseDetailPage
          organizationId={orgId}
          serviceCase={lookup.serviceCase}
          selectedBookingId={selectedBookingId}
          returnHref={returnHref}
        />
      )}
    </div>
  );
}

import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { requireOrgContext } from "@/shared/auth/guards";
import { orgOpsApi } from "@/features/org-ops/api/org-ops.adapter";
import { OrgBookingsTable } from "@/features/org-ops/components/org-bookings-table";
import { PageHeader } from "@/shared/ui/page-header";
import { EmptyState } from "@/shared/ui/empty-state";
import { ServerPagination } from "@/shared/ui/server-pagination";
import { Button } from "@/shared/ui/button";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

const queuePresets = [
  { label: "Đang xử lý", queue: "active", purpose: undefined, status: undefined },
  { label: "Chờ điều phối khảo sát", queue: "active", purpose: "DIAGNOSTIC", status: "REQUESTED" },
  { label: "Đang khảo sát", queue: "active", purpose: "DIAGNOSTIC", status: "IN_PROGRESS" },
  { label: "Chờ điều phối sửa chữa", queue: "active", purpose: "REPAIR", status: "REQUESTED" },
  { label: "Đang sửa chữa", queue: "active", purpose: "REPAIR", status: "IN_PROGRESS" },
  { label: "Chờ nghiệm thu", queue: "active", purpose: undefined, status: "COMPLETED_PENDING_ACCEPTANCE" },
  { label: "Lịch sử", queue: "history", purpose: undefined, status: undefined },
] as const;

const statuses = {
  REQUESTED: "Chờ điều phối",
  ASSIGNED: "Đã điều phối",
  IN_PROGRESS: "Đang thực hiện",
  WAITING_FOR_PARTS: "Chờ linh kiện",
  COMPLETED_PENDING_ACCEPTANCE: "Chờ nghiệm thu",
  REVISION_REQUESTED: "Yêu cầu làm lại",
  DISPUTED: "Tranh chấp",
  COMPLETED: "Đã hoàn thành",
  ACCEPTED: "Đã nghiệm thu",
  CANCELLED: "Đã hủy",
  CUSTOMER_NO_SHOW: "Khách vắng mặt",
  CLOSED_UNRESOLVED: "Đã đóng",
};

const purposes = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Bảo hành",
};

export default async function OrgBookingsPage({ searchParams }: {
  searchParams: Promise<{ page?: string; status?: string; purpose?: string; queue?: string }>;
}) {
  const ctx = await requireOrgContext();
  if (ctx.activeOrganization.organizationStatus !== "APPROVED") redirect("/org/status");

  const sp = await searchParams;
  const requestedPage = Number(sp.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const status = sp.status && Object.hasOwn(statuses, sp.status) ? sp.status : undefined;
  const purpose = sp.purpose && Object.hasOwn(purposes, sp.purpose) ? sp.purpose : undefined;
  const queue = sp.queue === "history" || sp.queue === "all" ? sp.queue : "active";
  const { organizationId } = ctx.activeOrganization;
  const { items: bookings, pagination } = await orgOpsApi.listBookingsPage(organizationId, page, 20, {
    status, purpose, historical: queue === "all" ? undefined : queue === "history",
  });

  return (
    <div className="space-y-6">
      <PageHeader title="Đặt lịch dịch vụ" description="Theo dõi và điều phối các lịch hẹn của tổ chức." />
      <nav aria-label="Hàng đợi nhanh" className="flex flex-wrap gap-2">
        {queuePresets.map((preset) => {
          const activePreset =
            queue === preset.queue &&
            (purpose ?? undefined) === preset.purpose &&
            (status ?? undefined) === preset.status;
          const params = new URLSearchParams({ queue: preset.queue });
          if (preset.purpose) params.set("purpose", preset.purpose);
          if (preset.status) params.set("status", preset.status);
          return (
            <Button
              key={preset.label}
              asChild
              size="sm"
              variant={activePreset ? "default" : "outline"}
            >
              <Link href={`/org/bookings?${params.toString()}`}>{preset.label}</Link>
            </Button>
          );
        })}
      </nav>
      <form action="/org/bookings" method="get" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm">Hàng đợi
          <NativeSelect name="queue" defaultValue={queue}>
            <NativeSelectOption value="active">Đang xử lý</NativeSelectOption>
            <NativeSelectOption value="history">Lịch sử</NativeSelectOption>
            <NativeSelectOption value="all">Tất cả lịch</NativeSelectOption>
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">Loại lịch
          <NativeSelect name="purpose" defaultValue={purpose ?? ""}>
            <NativeSelectOption value="">Tất cả loại lịch</NativeSelectOption>
            {Object.entries(purposes).map(([key, label]) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </label>
        <label className="grid gap-1 text-sm">Trạng thái
          <NativeSelect name="status" defaultValue={status ?? ""}>
            <NativeSelectOption value="">Tất cả trạng thái</NativeSelectOption>
            {Object.entries(statuses).map(([key, label]) => <NativeSelectOption key={key} value={key}>{label}</NativeSelectOption>)}
          </NativeSelect>
        </label>
        <Button type="submit">Áp dụng bộ lọc</Button>
      </form>
      {bookings.length === 0 ? (
        <EmptyState icon={CalendarCheck} title="Không có lịch hẹn phù hợp" description="Đổi bộ lọc để xem các lịch hẹn khác." />
      ) : <OrgBookingsTable key={bookings.map((booking) => `${booking.id}:${booking.version}`).join(",")}
        organizationId={organizationId} initialBookings={bookings} />}
      <ServerPagination page={pagination.page} totalPages={pagination.totalPages} totalItems={pagination.totalItems}
        basePath="/org/bookings" searchParams={{ status, purpose, queue }} />
    </div>
  );
}

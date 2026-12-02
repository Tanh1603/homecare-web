"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { CalendarCheck, FileText } from "lucide-react";
import type {
  OrgBookingItem,
  OrgServiceRequestItem,
} from "../api/org-ops.adapter";
import { OrgRequestsPanel } from "./org-requests-panel";
import { OrgBookingsTable } from "./org-bookings-table";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { ServerPagination } from "@/shared/ui/server-pagination";
import { cn } from "@/shared/lib/utils";

const BOOKING_QUEUE_PRESETS = [
  { label: "Đang xử lý", queue: "active", purpose: undefined, status: undefined },
  { label: "Chờ điều phối khảo sát", queue: "active", purpose: "DIAGNOSTIC", status: "REQUESTED" },
  { label: "Đang khảo sát", queue: "active", purpose: "DIAGNOSTIC", status: "IN_PROGRESS" },
  { label: "Chờ điều phối sửa chữa", queue: "active", purpose: "REPAIR", status: "REQUESTED" },
  { label: "Đang sửa chữa", queue: "active", purpose: "REPAIR", status: "IN_PROGRESS" },
  { label: "Chờ nghiệm thu", queue: "active", purpose: undefined, status: "COMPLETED_PENDING_ACCEPTANCE" },
  { label: "Lịch sử", queue: "history", purpose: undefined, status: undefined },
] as const;

export const BOOKING_STATUS_OPTIONS = {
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
} as const;

export const BOOKING_PURPOSE_OPTIONS = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Bảo hành",
} as const;

export function OrgOperationsWorkspace({
  organizationId,
  activeTab,
  selectedId = null,
  initialRequests,
  requestsError = null,
  initialBookings,
  bookingsPagination,
  bookingQueue = "active",
  bookingPurpose,
  bookingStatus,
}: {
  organizationId: string;
  activeTab: "requests" | "bookings";
  selectedId?: string | null;
  initialRequests: OrgServiceRequestItem[];
  requestsError?: string | null;
  initialBookings: OrgBookingItem[];
  bookingsPagination: { page: number; totalPages: number; totalItems: number };
  bookingQueue?: "active" | "history" | "all";
  bookingPurpose?: string;
  bookingStatus?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const updateUrl = React.useCallback(
    (patch: Record<string, string | null | undefined>) => {
      const next = new URLSearchParams(searchParams?.toString() ?? "");
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "") next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const urlTab = searchParams?.get("tab") === "bookings" ? "bookings" : activeTab;
  const currentTab =
    searchParams?.get("tab") === "requests" ? "requests" : urlTab;
  const currentSelected = searchParams?.get("selected") ?? selectedId;

  const switchTab = React.useCallback(
    (nextTab: "requests" | "bookings") => {
      updateUrl({
        tab: nextTab,
        selected: null,
        page: null,
        status: null,
        purpose: null,
        queue: null,
      });
    },
    [updateUrl]
  );

  const openLinkedBooking = React.useCallback(
    (bookingId: string) => {
      updateUrl({
        tab: "bookings",
        selected: bookingId,
        queue: "all",
        status: null,
        purpose: null,
        page: null,
      });
    },
    [updateUrl]
  );

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Phân hệ vận hành dịch vụ"
        className="flex flex-wrap items-center gap-2 border-b border-border pb-3"
      >
        <button
          type="button"
          role="tab"
          aria-selected={currentTab === "requests"}
          onClick={() => switchTab("requests")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            currentTab === "requests"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <FileText className="h-3.5 w-3.5" />
          Yêu cầu &amp; Báo giá ({initialRequests.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={currentTab === "bookings"}
          onClick={() => switchTab("bookings")}
          className={cn(
            "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium transition-colors",
            currentTab === "bookings"
              ? "border-primary/30 bg-accent text-accent-foreground"
              : "border-border bg-card text-muted-foreground hover:text-foreground"
          )}
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          Điều phối &amp; Lịch hẹn ({bookingsPagination.totalItems})
        </button>
      </div>

      {currentTab === "requests" ? (
        <OrgRequestsPanel
          organizationId={organizationId}
          initialRequests={initialRequests}
          initialError={requestsError}
          selectedRequestId={currentSelected}
          onSelectRequest={(id) => updateUrl({ tab: "requests", selected: id })}
          onOpenBooking={openLinkedBooking}
        />
      ) : (
        <div className="space-y-5">
          <nav aria-label="Hàng đợi nhanh" className="flex flex-wrap gap-2">
            {BOOKING_QUEUE_PRESETS.map((preset) => {
              const activePreset =
                bookingQueue === preset.queue &&
                (bookingPurpose ?? undefined) === preset.purpose &&
                (bookingStatus ?? undefined) === preset.status;
              const params = new URLSearchParams({
                tab: "bookings",
                queue: preset.queue,
              });
              if (preset.purpose) params.set("purpose", preset.purpose);
              if (preset.status) params.set("status", preset.status);
              return (
                <Button
                  key={preset.label}
                  asChild
                  size="sm"
                  variant={activePreset ? "default" : "outline"}
                >
                  <Link href={`/org/operations?${params.toString()}`}>
                    {preset.label}
                  </Link>
                </Button>
              );
            })}
          </nav>

          <form
            action="/org/operations"
            method="get"
            className="flex flex-wrap items-end gap-3"
          >
            <input type="hidden" name="tab" value="bookings" />
            <label className="grid gap-1 text-sm">
              Hàng đợi
              <NativeSelect name="queue" defaultValue={bookingQueue}>
                <NativeSelectOption value="active">Đang xử lý</NativeSelectOption>
                <NativeSelectOption value="history">Lịch sử</NativeSelectOption>
                <NativeSelectOption value="all">Tất cả lịch</NativeSelectOption>
              </NativeSelect>
            </label>
            <label className="grid gap-1 text-sm">
              Loại lịch
              <NativeSelect name="purpose" defaultValue={bookingPurpose ?? ""}>
                <NativeSelectOption value="">Tất cả loại lịch</NativeSelectOption>
                {Object.entries(BOOKING_PURPOSE_OPTIONS).map(([key, label]) => (
                  <NativeSelectOption key={key} value={key}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <label className="grid gap-1 text-sm">
              Trạng thái
              <NativeSelect name="status" defaultValue={bookingStatus ?? ""}>
                <NativeSelectOption value="">Tất cả trạng thái</NativeSelectOption>
                {Object.entries(BOOKING_STATUS_OPTIONS).map(([key, label]) => (
                  <NativeSelectOption key={key} value={key}>
                    {label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </label>
            <Button type="submit">Áp dụng bộ lọc</Button>
          </form>

          {initialBookings.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="Không có lịch hẹn phù hợp"
              description="Đổi bộ lọc để xem các lịch hẹn khác."
            />
          ) : (
            <OrgBookingsTable
              key={initialBookings.map((b) => `${b.id}:${b.version}`).join(",")}
              organizationId={organizationId}
              initialBookings={initialBookings}
              selectedBookingId={currentSelected}
              onSelectBooking={(id) =>
                updateUrl({ tab: "bookings", selected: id })
              }
              splitPane
            />
          )}

          <ServerPagination
            page={bookingsPagination.page}
            totalPages={bookingsPagination.totalPages}
            totalItems={bookingsPagination.totalItems}
            basePath="/org/operations"
            searchParams={{
              tab: "bookings",
              status: bookingStatus,
              purpose: bookingPurpose,
              queue: bookingQueue,
            }}
          />
        </div>
      )}
    </div>
  );
}

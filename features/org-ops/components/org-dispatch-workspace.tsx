"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserCheck,
  Wrench,
} from "lucide-react";
import type { OrgBookingItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import {
  ALLOCATION_LABELS,
  ASSIGNMENT_STATUS_LABELS,
  bookingAssignmentAction,
  formatBookingTime,
  OrgBookingAssignDialog,
} from "./org-booking-assign-dialog";
import {
  buildTechnicianDispatchRows,
  classifyDispatchQueue,
  classifyDispatchVisualState,
  computeDispatchRange,
  computeOffShiftSegments,
  computeTimelineBlockPercent,
  computeTimelineWindow,
  formatAppointmentWindow,
  formatVnDayHeader,
  shiftDispatchAnchor,
  toAssignTarget,
  todayVnIso,
  type DispatchViewMode,
  type DispatchVisualState,
} from "../lib/dispatch-board";
import { formatBookingServiceName, PURPOSE_LABELS } from "../lib/service-labels";
import {
  buildCategoryLookup,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";
import { useIsMobile } from "@/shared/hooks/use-mobile";
import { cn, formatShortId, formatVnd } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ContextInspector } from "@/shared/ui/context-inspector";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";

const DISPATCH_STATUS_OPTIONS = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "REQUESTED", label: "Chờ điều phối" },
  { value: "ASSIGNED", label: "Đã phân công" },
  { value: "IN_PROGRESS", label: "Đang thực hiện" },
  { value: "WAITING_FOR_PARTS", label: "Chờ linh kiện" },
  { value: "REVISION_REQUESTED", label: "Yêu cầu làm lại" },
  { value: "COMPLETED_PENDING_ACCEPTANCE", label: "Chờ nghiệm thu" },
  { value: "DISPUTED", label: "Tranh chấp" },
] as const;

const BLOCK_TONE_CLASSES: Record<DispatchVisualState, string> = {
  ASSIGNED:
    "border-emerald-600/25 bg-emerald-500/15 text-emerald-950 hover:bg-emerald-500/20 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-100",
  IN_PROGRESS:
    "border-sky-600/25 bg-sky-500/15 text-sky-950 hover:bg-sky-500/20 dark:border-sky-400/30 dark:bg-sky-500/20 dark:text-sky-100",
  ATTENTION:
    "border-amber-600/30 bg-amber-500/18 text-amber-950 hover:bg-amber-500/25 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-100",
};

const BLOCK_SUBTITLE_CLASSES: Record<DispatchVisualState, string> = {
  ASSIGNED: "text-emerald-800/80 dark:text-emerald-200/80",
  IN_PROGRESS: "text-sky-800/80 dark:text-sky-200/80",
  ATTENTION: "text-amber-900/80 dark:text-amber-200/80",
};

function formatDisplayDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

function matchesBookingSearch(
  booking: BookingDetailDto,
  normalizedQuery: string
): boolean {
  if (!normalizedQuery) return true;
  const clean = normalizedQuery.replace(/^#+/, "");
  return [
    booking.id,
    booking.requesterName,
    booking.serviceName,
    booking.address,
    booking.assignedTechnicianName,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("vi")
    .includes(clean);
}

export function OrgDispatchWorkspace({
  organizationId,
  initialDate,
}: {
  organizationId: string;
  initialDate?: string;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const isMobile = useIsMobile();

  const urlDate = searchParams?.get("date");
  const urlMode = searchParams?.get("mode");
  const urlTech = searchParams?.get("tech") ?? "";
  const urlStatus = searchParams?.get("status") ?? "";
  const urlSearch = searchParams?.get("search") ?? "";

  const anchorDate =
    urlDate && /^\d{4}-\d{2}-\d{2}$/.test(urlDate)
      ? urlDate
      : initialDate ?? todayVnIso();
  const viewMode: DispatchViewMode = urlMode === "week" ? "week" : "day";

  const [filtersOpen, setFiltersOpen] = React.useState(
    Boolean(urlTech || urlStatus || urlSearch)
  );
  const [selectedBookingId, setSelectedBookingId] = React.useState<string | null>(
    null
  );
  const [assignTarget, setAssignTarget] = React.useState<OrgBookingItem | null>(
    null
  );

  const range = React.useMemo(
    () => computeDispatchRange(anchorDate, viewMode),
    [anchorDate, viewMode]
  );

  const updateUrlParams = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(searchParams?.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (!v) next.delete(k);
        else next.set(k, v);
      }
      const qs = next.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams]
  );

  const categoriesQuery = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categoriesQuery.data),
    [categoriesQuery.data]
  );

  const calendarQuery = useQuery({
    queryKey: ["org-calendar", organizationId, range.from, range.to],
    queryFn: () =>
      orgOpsHttpApi.getOrganizationCalendar(organizationId, {
        from: range.from,
        to: range.to,
      }),
  });

  const bookingsQuery = useQuery({
    queryKey: ["org", organizationId, "dispatch-bookings"],
    queryFn: () =>
      orgOpsHttpApi.listAllOrganizationBookings(organizationId, {
        historical: false,
      }),
  });

  const allBookings = React.useMemo(
    () => bookingsQuery.data ?? [],
    [bookingsQuery.data]
  );

  const normalizedSearch = urlSearch.trim().toLocaleLowerCase("vi");

  const filteredBookings = React.useMemo(
    () =>
      allBookings.filter(
        (b) =>
          (!urlStatus || b.status === urlStatus) &&
          matchesBookingSearch(b, normalizedSearch)
      ),
    [allBookings, urlStatus, normalizedSearch]
  );

  const queueItems = React.useMemo(
    () => classifyDispatchQueue(filteredBookings),
    [filteredBookings]
  );

  const allTechnicianRows = React.useMemo(
    () =>
      buildTechnicianDispatchRows(
        calendarQuery.data?.technicians ?? [],
        filteredBookings,
        range.dates
      ),
    [calendarQuery.data?.technicians, filteredBookings, range.dates]
  );

  const technicianRows = React.useMemo(
    () =>
      urlTech
        ? allTechnicianRows.filter((r) => r.technician.technicianId === urlTech)
        : allTechnicianRows,
    [allTechnicianRows, urlTech]
  );

  const timelineWindow = React.useMemo(
    () => computeTimelineWindow(technicianRows, range.from),
    [technicianRows, range.from]
  );

  const selectedBooking = React.useMemo(
    () => allBookings.find((b) => b.id === selectedBookingId) ?? null,
    [allBookings, selectedBookingId]
  );

  const selectedAssignAction = React.useMemo(
    () =>
      selectedBooking
        ? bookingAssignmentAction({
            status: selectedBooking.status,
            allocationStatus: selectedBooking.allocationStatus,
            assignedTechnicianId: selectedBooking.assignedTechnicianId,
            version: selectedBooking.version,
          })
        : null,
    [selectedBooking]
  );

  const isLoading = calendarQuery.isLoading || bookingsQuery.isLoading;
  const hasError = calendarQuery.isError || bookingsQuery.isError;
  const activeFilterCount = [urlTech, urlStatus, urlSearch].filter(Boolean).length;

  const handleRefresh = () => {
    void queryClient.invalidateQueries({
      queryKey: ["org", organizationId, "dispatch-bookings"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["org-calendar", organizationId],
    });
  };

  const handleSearchSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const raw = new FormData(e.currentTarget).get("search");
    const nextSearch = typeof raw === "string" ? raw.trim() : "";
    updateUrlParams({ search: nextSearch || null });
  };

  const handleAssigned = () => {
    void queryClient.invalidateQueries({
      queryKey: ["org", organizationId, "dispatch-bookings"],
    });
    void queryClient.invalidateQueries({
      queryKey: ["org-calendar", organizationId],
    });
    void queryClient.invalidateQueries({
      queryKey: ["org-booking-assignment", organizationId],
    });
  };

  return (
    <div className="min-w-0 space-y-4">
      {/* Compact Primary Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => updateUrlParams({ date: todayVnIso() })}
            className="rounded-lg bg-card"
          >
            Hôm nay
          </Button>
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Khoảng thời gian trước"
              onClick={() =>
                updateUrlParams({
                  date: shiftDispatchAnchor(anchorDate, viewMode, -1),
                })
              }
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <label className="relative inline-flex cursor-pointer items-center rounded-md px-2 py-1 text-sm font-semibold tabular-nums text-foreground hover:bg-muted/60">
              <span>{formatDisplayDate(anchorDate)}</span>
              <input
                type="date"
                aria-label="Chọn ngày điều phối"
                value={anchorDate}
                onChange={(e) => {
                  if (e.target.value) updateUrlParams({ date: e.target.value });
                }}
                className="sr-only"
              />
            </label>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              aria-label="Khoảng thời gian sau"
              onClick={() =>
                updateUrlParams({
                  date: shiftDispatchAnchor(anchorDate, viewMode, 1),
                })
              }
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant={filtersOpen || activeFilterCount > 0 ? "secondary" : "outline"}
            size="sm"
            onClick={() => setFiltersOpen((prev) => !prev)}
            className="rounded-lg"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Bộ lọc
            {activeFilterCount > 0 ? (
              <span className="ml-1 rounded-full bg-primary px-1.5 py-0.2 text-[10px] font-semibold text-primary-foreground tabular-nums">
                {activeFilterCount}
              </span>
            ) : null}
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label="Làm mới dữ liệu"
            onClick={handleRefresh}
            disabled={isLoading}
          >
            <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} />
          </Button>

          <div
            role="group"
            aria-label="Chế độ hiển thị lịch"
            className="inline-flex items-center gap-1 rounded-lg bg-muted/50 p-0.5"
          >
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => updateUrlParams({ mode: "day" })}
              className={cn(
                "h-7 rounded-md px-3 text-xs font-medium",
                viewMode === "day"
                  ? "bg-emerald-500/15 text-primary hover:bg-emerald-500/20"
                  : "text-muted-foreground"
              )}
            >
              Ngày
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => updateUrlParams({ mode: "week" })}
              className={cn(
                "h-7 rounded-md px-3 text-xs font-medium",
                viewMode === "week"
                  ? "bg-emerald-500/15 text-primary hover:bg-emerald-500/20"
                  : "text-muted-foreground"
              )}
            >
              Tuần
            </Button>
          </div>
        </div>
      </div>

      {/* Collapsible Secondary Filter Strip */}
      {filtersOpen ? (
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-card p-3">
          <NativeSelect
            aria-label="Lọc theo kỹ thuật viên"
            value={urlTech}
            onChange={(e) => updateUrlParams({ tech: e.target.value || null })}
            className="w-full sm:w-48"
          >
            <NativeSelectOption value="">Tất cả kỹ thuật viên</NativeSelectOption>
            {(calendarQuery.data?.technicians ?? []).map((t) => (
              <NativeSelectOption key={t.technicianId} value={t.technicianId}>
                {t.fullName}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          <NativeSelect
            aria-label="Lọc theo trạng thái lịch hẹn"
            value={urlStatus}
            onChange={(e) => updateUrlParams({ status: e.target.value || null })}
            className="w-full sm:w-44"
          >
            {DISPATCH_STATUS_OPTIONS.map((opt) => (
              <NativeSelectOption key={opt.value} value={opt.value}>
                {opt.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>

          <form
            onSubmit={handleSearchSubmit}
            className="flex min-w-0 flex-1 items-center gap-1.5 sm:min-w-52"
          >
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                key={urlSearch}
                name="search"
                defaultValue={urlSearch}
                placeholder="Tìm mã đơn, khách, địa chỉ..."
                aria-label="Tìm lịch hẹn điều phối"
                className="pl-8"
              />
            </div>
            <Button type="submit" variant="outline" size="sm">
              Lọc
            </Button>
          </form>
        </div>
      ) : null}

      {hasError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive bg-destructive/5 p-4 text-sm"
        >
          <p className="text-destructive">
            Không thể tải dữ liệu điều phối từ máy chủ. Vui lòng thử lại.
          </p>
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            Thử lại
          </Button>
        </div>
      ) : null}

      {/* Main Split Workspace */}
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Left: Chờ phân công */}
        <section
          aria-label="Hàng đợi cần điều phối"
          className="w-full shrink-0 space-y-2.5 lg:w-64"
        >
          <div className="flex items-center justify-between px-0.5">
            <h2 className="text-sm font-semibold text-foreground">
              Chờ phân công
            </h2>
            {queueItems.length > 0 ? (
              <span className="text-xs font-medium text-muted-foreground tabular-nums">
                {queueItems.length}
              </span>
            ) : null}
          </div>

          {isLoading ? (
            <div className="space-y-2.5">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : queueItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card/50 px-4 py-8 text-center text-xs text-muted-foreground">
              Không có lịch hẹn chờ phân công.
            </div>
          ) : (
            <div className="space-y-2.5">
              {queueItems.map(({ booking, category, reasonLabel }) => {
                const serviceTitle = formatBookingServiceName(
                  booking.serviceName,
                  categoryLookup
                );
                const canAssign = Boolean(
                  bookingAssignmentAction({
                    status: booking.status,
                    allocationStatus: booking.allocationStatus,
                    assignedTechnicianId: booking.assignedTechnicianId,
                    version: booking.version,
                  })
                );
                const timeOrReason = booking.preferredStart
                  ? formatAppointmentWindow(booking)
                  : reasonLabel;

                return (
                  <div
                    key={booking.id}
                    className={cn(
                      "rounded-xl border bg-card p-3.5 transition-colors",
                      selectedBookingId === booking.id
                        ? "border-primary bg-primary/5"
                        : "border-border hover:border-border/80"
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedBookingId(booking.id)}
                      className="w-full text-left focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      <p className="truncate text-sm font-semibold text-foreground">
                        {serviceTitle}
                      </p>
                      <p
                        className={cn(
                          "mt-0.5 truncate text-xs tabular-nums",
                          category === "FAILED"
                            ? "font-medium text-destructive"
                            : "text-muted-foreground"
                        )}
                      >
                        {category === "FAILED" ? reasonLabel : timeOrReason}
                      </p>
                    </button>

                    {canAssign ? (
                      <button
                        type="button"
                        onClick={() => setAssignTarget(toAssignTarget(booking))}
                        className="mt-2 inline-flex items-center text-xs font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        Phân công
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Right: Hourly Timeline Grid (Day) or 7-Day Matrix (Week) */}
        <section
          aria-label="Lịch điều phối kỹ thuật viên"
          className="min-w-0 flex-1 space-y-2.5"
        >
          {isLoading ? (
            <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : technicianRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card px-4 py-12 text-center text-sm text-muted-foreground">
              Không có kỹ thuật viên hoạt động phù hợp bộ lọc.
            </div>
          ) : viewMode === "day" && !isMobile ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <div className="min-w-170">
                {/* Timeline Axis Header */}
                <div className="grid grid-cols-[156px_minmax(0,1fr)] border-b border-border">
                  <div className="px-4 py-3 text-xs font-medium text-muted-foreground">
                    Kỹ thuật viên
                  </div>
                  <div className="relative h-10 border-l border-border">
                    {timelineWindow.ticks.map((hour) => {
                      const mins = hour * 60;
                      const isStart = mins === timelineWindow.startMin;
                      const isEnd = mins === timelineWindow.endMin;
                      const pct =
                        ((mins - timelineWindow.startMin) /
                          timelineWindow.totalMin) *
                        100;
                      return (
                        <div
                          key={hour}
                          style={isEnd ? { right: 0 } : { left: `${pct}%` }}
                          className={cn(
                            "absolute inset-y-0 flex items-center text-xs font-medium tabular-nums text-muted-foreground",
                            isStart
                              ? "pl-1.5"
                              : isEnd
                                ? "pr-1.5"
                                : "-translate-x-1/2"
                          )}
                        >
                          {hour}:00
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Technician Rows */}
                {technicianRows.map((row) => {
                  const day = row.daysByDate.get(range.from);
                  const offSegments = computeOffShiftSegments(day, timelineWindow);
                  const dayAppointments =
                    row.appointmentsByDate.get(range.from) ?? [];
                  const laneCount = Math.max(
                    1,
                    ...dayAppointments.map((a) => a.laneIndex + 1)
                  );
                  const rowHeightPx = Math.max(80, laneCount * 56 + 16);
                  const isOff =
                    !day ||
                    day.dayStatus === "OFF" ||
                    day.dayStatus === "UNSCHEDULED";

                  return (
                    <div
                      key={row.technician.technicianId}
                      className="grid grid-cols-[156px_minmax(0,1fr)] border-t border-border first:border-t-0"
                    >
                      <div className="flex flex-col justify-center gap-1 px-4 py-3.5">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {row.technician.fullName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {!day
                            ? "Chưa có lịch"
                            : isOff
                              ? "Ngoài ca"
                              : "Ca làm việc"}
                        </p>
                        {row.unscheduledAppointments.map(({ booking }) => (
                          <button
                            key={booking.id}
                            type="button"
                            onClick={() => setSelectedBookingId(booking.id)}
                            className="truncate rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-left text-[10px] font-medium text-amber-900 hover:bg-amber-500/25 dark:text-amber-200"
                          >
                            Chưa có giờ · #
                            {formatShortId(booking.id)}
                          </button>
                        ))}
                      </div>

                      <div
                        style={{ minHeight: `${rowHeightPx}px` }}
                        className="relative border-l border-border"
                      >
                        {/* Vertical Hour Lines */}
                        {timelineWindow.ticks.map((hour) => {
                          const mins = hour * 60;
                          if (
                            mins <= timelineWindow.startMin ||
                            mins >= timelineWindow.endMin
                          ) {
                            return null;
                          }
                          const pct =
                            ((mins - timelineWindow.startMin) /
                              timelineWindow.totalMin) *
                            100;
                          return (
                            <div
                              key={hour}
                              style={{ left: `${pct}%` }}
                              className="pointer-events-none absolute inset-y-0 border-l border-border/50"
                            />
                          );
                        })}

                        {/* Off-shift Shading */}
                        {offSegments.map((seg, idx) => (
                          <div
                            key={idx}
                            style={{
                              left: `${seg.leftPct}%`,
                              width: `${seg.widthPct}%`,
                            }}
                            className="pointer-events-none absolute inset-y-0 bg-muted/55"
                          />
                        ))}

                        {/* Appointment Blocks */}
                        {dayAppointments.map(({ booking, hasOverlap, laneIndex }) => {
                          const pos = computeTimelineBlockPercent(
                            booking.preferredStart,
                            booking.preferredEnd,
                            timelineWindow,
                            range.from
                          );
                          if (!pos) return null;
                          const visualState = classifyDispatchVisualState(
                            booking,
                            hasOverlap
                          );
                          const serviceTitle = formatBookingServiceName(
                            booking.serviceName,
                            categoryLookup
                          );

                          return (
                            <button
                              key={booking.id}
                              type="button"
                              onClick={() => setSelectedBookingId(booking.id)}
                              style={{
                                left: `${pos.leftPct}%`,
                                width: `${pos.widthPct}%`,
                                top: `${8 + laneIndex * 56}px`,
                                height: "48px",
                              }}
                              className={cn(
                                "absolute z-10 flex flex-col justify-center rounded-lg border px-2.5 py-1 text-left transition-colors focus-visible:outline-2 focus-visible:outline-primary",
                                BLOCK_TONE_CLASSES[visualState],
                                selectedBookingId === booking.id &&
                                  "ring-2 ring-primary ring-offset-1"
                              )}
                            >
                              <p className="truncate text-xs font-semibold">
                                {serviceTitle}
                              </p>
                              <p
                                className={cn(
                                  "truncate text-[11px]",
                                  BLOCK_SUBTITLE_CLASSES[visualState]
                                )}
                              >
                                {hasOverlap
                                  ? "Trùng giờ"
                                  : booking.requesterName?.trim() || "Lịch hẹn"}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : viewMode === "week" && !isMobile ? (
            <div className="overflow-x-auto rounded-xl border border-border bg-card p-3">
              <div className="min-w-205 space-y-2">
                <div className="grid grid-cols-[160px_repeat(7,minmax(0,1fr))] gap-2 border-b border-border pb-2 text-xs font-medium text-muted-foreground">
                  <div>Kỹ thuật viên</div>
                  {range.dates.map((d) => (
                    <div key={d} className="text-center">
                      {formatVnDayHeader(d)}
                    </div>
                  ))}
                </div>
                {technicianRows.map((row) => {
                  const workingDaysCount = range.dates.filter((d) => {
                    const item = row.daysByDate.get(d);
                    return (
                      item &&
                      item.dayStatus !== "OFF" &&
                      item.dayStatus !== "UNSCHEDULED"
                    );
                  }).length;
                  return (
                    <div
                      key={row.technician.technicianId}
                      className="grid grid-cols-[160px_repeat(7,minmax(0,1fr))] gap-2 border-t border-border pt-2 first:border-t-0"
                    >
                      <div className="min-w-0 space-y-1 pr-2">
                        <p className="truncate text-sm font-semibold text-foreground">
                          {row.technician.fullName}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {workingDaysCount}/{range.dates.length} ngày có ca
                        </p>
                        {row.unscheduledAppointments.map(({ booking }) => (
                          <button
                            key={booking.id}
                            type="button"
                            onClick={() => setSelectedBookingId(booking.id)}
                            className="block w-full truncate rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-left text-[10px] font-medium text-amber-900 hover:bg-amber-500/25 dark:text-amber-200"
                          >
                            Chưa có giờ · #{formatShortId(booking.id)}
                          </button>
                        ))}
                      </div>
                      {range.dates.map((dateIso) => {
                        const day = row.daysByDate.get(dateIso);
                        const appts = row.appointmentsByDate.get(dateIso) ?? [];
                        const isOff =
                          !day ||
                          day.dayStatus === "OFF" ||
                          day.dayStatus === "UNSCHEDULED";
                        return (
                          <div
                            key={dateIso}
                            className={cn(
                              "min-h-18 space-y-1.5 rounded-lg border border-border/60 p-1.5",
                              isOff ? "bg-muted/55" : "bg-background"
                            )}
                          >
                            {isOff && appts.length === 0 ? (
                              <p className="px-1 py-0.5 text-[10px] text-muted-foreground">
                                {day ? "Ngoài ca" : "Chưa có lịch"}
                              </p>
                            ) : null}
                            {appts.map(({ booking, hasOverlap }) => {
                              const visualState = classifyDispatchVisualState(
                                booking,
                                hasOverlap
                              );
                              return (
                                <button
                                  key={booking.id}
                                  type="button"
                                  onClick={() => setSelectedBookingId(booking.id)}
                                  className={cn(
                                    "w-full rounded-md border px-2 py-1 text-left transition-colors",
                                    BLOCK_TONE_CLASSES[visualState]
                                  )}
                                >
                                  <p className="truncate text-[11px] font-semibold">
                                    {formatBookingServiceName(
                                      booking.serviceName,
                                      categoryLookup
                                    )}
                                  </p>
                                  <p
                                    className={cn(
                                      "truncate text-[10px] tabular-nums",
                                      BLOCK_SUBTITLE_CLASSES[visualState]
                                    )}
                                  >
                                    {formatAppointmentWindow(booking)}
                                  </p>
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Mobile Stacked Agenda */
            <div className="space-y-2.5">
              {technicianRows.map((row) => {
                const visibleAppointments =
                  viewMode === "day"
                    ? row.appointmentsByDate.get(range.from) ?? []
                    : range.dates.flatMap(
                        (d) => row.appointmentsByDate.get(d) ?? []
                      );
                const day = viewMode === "day" ? row.daysByDate.get(range.from) : undefined;
                const isDayOff =
                  viewMode === "day" &&
                  (!day ||
                    day.dayStatus === "OFF" ||
                    day.dayStatus === "UNSCHEDULED");
                const mobileItems = [
                  ...visibleAppointments,
                  ...row.unscheduledAppointments,
                ];
                return (
                  <div
                    key={row.technician.technicianId}
                    className="rounded-xl border border-border bg-card p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-foreground">
                          {row.technician.fullName}
                        </p>
                        {viewMode === "day" ? (
                          <p className="text-[11px] text-muted-foreground">
                            {!day ? "Chưa có lịch" : isDayOff ? "Ngoài ca" : "Ca làm việc"}
                          </p>
                        ) : null}
                      </div>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {mobileItems.length} lịch hẹn
                      </span>
                    </div>
                    {mobileItems.length === 0 ? (
                      <p className="mt-2 text-xs text-muted-foreground">
                        Chưa có lịch hẹn trong khoảng thời gian này.
                      </p>
                    ) : (
                      <div className="mt-2.5 space-y-2">
                        {mobileItems.map(({ booking, dateIso, hasOverlap }) => {
                          const visualState = classifyDispatchVisualState(
                            booking,
                            hasOverlap
                          );
                          const timeLabel =
                            viewMode === "week" && dateIso
                              ? `${formatVnDayHeader(dateIso)} · ${formatAppointmentWindow(booking)}`
                              : formatAppointmentWindow(booking);
                          return (
                            <button
                              key={booking.id}
                              type="button"
                              onClick={() => setSelectedBookingId(booking.id)}
                              className={cn(
                                "w-full rounded-lg border px-3 py-2 text-left",
                                BLOCK_TONE_CLASSES[visualState]
                              )}
                            >
                              <p className="truncate text-xs font-semibold">
                                {formatBookingServiceName(
                                  booking.serviceName,
                                  categoryLookup
                                )}
                              </p>
                              <p
                                className={cn(
                                  "text-[11px] tabular-nums",
                                  BLOCK_SUBTITLE_CLASSES[visualState]
                                )}
                              >
                                {timeLabel} ·{" "}
                                {booking.requesterName?.trim() || "Lịch hẹn"}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Semantic Legend */}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 px-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/35" />
              Đã phân công
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-500/35" />
              Đang thực hiện
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500/45" />
              Cần chú ý
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/25" />
              Ngoài ca
            </span>
          </div>
        </section>
      </div>

      {/* Booking Inspector Drawer */}
      <ContextInspector
        open={Boolean(selectedBooking)}
        onClose={() => setSelectedBookingId(null)}
        title={
          selectedBooking
            ? `Lịch hẹn #${formatShortId(selectedBooking.id)}`
            : "Chi tiết lịch hẹn"
        }
        subtitle={
          selectedBooking
            ? formatBookingServiceName(selectedBooking.serviceName, categoryLookup)
            : undefined
        }
        footer={
          selectedBooking ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/org/operations/${encodeURIComponent(`booking:${selectedBooking.id}`)}`}
                >
                  Mở hồ sơ đầy đủ
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </Link>
              </Button>
              {selectedAssignAction ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() =>
                    setAssignTarget(toAssignTarget(selectedBooking))
                  }
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {selectedAssignAction === "assign"
                    ? "Phân công KTV"
                    : "Đổi kỹ thuật viên"}
                </Button>
              ) : null}
            </div>
          ) : null
        }
      >
        {selectedBooking ? (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selectedBooking.status} domain="booking" />
              <Badge variant="outline">
                {ALLOCATION_LABELS[selectedBooking.allocationStatus] ??
                  selectedBooking.allocationStatus}
              </Badge>
              {selectedBooking.assignmentStatus ? (
                <Badge
                  variant={
                    selectedBooking.assignmentStatus === "COMMITTED"
                      ? "success"
                      : selectedBooking.assignmentStatus === "UNFULFILLABLE"
                        ? "destructive"
                        : "warning"
                  }
                >
                  {ASSIGNMENT_STATUS_LABELS[selectedBooking.assignmentStatus] ??
                    selectedBooking.assignmentStatus}
                </Badge>
              ) : null}
              {selectedBooking.purpose ? (
                <Badge variant="secondary">
                  {PURPOSE_LABELS[selectedBooking.purpose] ??
                    selectedBooking.purpose}
                </Badge>
              ) : null}
            </div>
            {selectedBooking.assignmentStatus === "OFFERED" &&
            selectedBooking.offerExpiresAt ? (
              <p className="text-xs tabular-nums text-amber-700 dark:text-amber-300">
                Chờ KTV xác nhận trước{" "}
                {formatBookingTime(selectedBooking.offerExpiresAt)}
              </p>
            ) : null}
            {selectedBooking.reassignmentReason ? (
              <p className="text-xs text-muted-foreground">
                Ghi chú điều phối: {selectedBooking.reassignmentReason}
              </p>
            ) : null}

            <div className="space-y-2 rounded-lg border border-border p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Thông tin lịch hẹn
              </p>
              <p>
                <span className="text-muted-foreground">Khách hàng: </span>
                <span className="font-medium">
                  {selectedBooking.requesterName?.trim() || "Khách hàng"}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Địa chỉ: </span>
                <span>{selectedBooking.address}</span>
              </p>
              <p className="tabular-nums">
                <span className="text-muted-foreground">Khung giờ mong muốn: </span>
                <span>
                  {formatBookingTime(
                    selectedBooking.preferredStart,
                    selectedBooking.preferredEnd
                  )}
                </span>
              </p>
              <p>
                <span className="text-muted-foreground">Kỹ thuật viên: </span>
                <span className="font-medium">
                  {selectedBooking.assignedTechnicianName?.trim() ||
                    "Chưa phân công"}
                </span>
              </p>
              {selectedBooking.deviceType ? (
                <p className="flex items-center gap-1.5">
                  <Wrench className="h-3.5 w-3.5 text-muted-foreground" />
                  <span>Thiết bị: {selectedBooking.deviceType}</span>
                </p>
              ) : null}
              <p className="tabular-nums">
                <span className="text-muted-foreground">Chi phí dự kiến: </span>
                <span className="font-semibold">
                  {selectedBooking.quotedPrice > 0
                    ? formatVnd(selectedBooking.quotedPrice)
                    : "Chưa chốt giá"}
                </span>
              </p>
            </div>

            {selectedBooking.pendingRescheduleBy ? (
              <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
                <p className="flex items-center gap-1.5 font-semibold text-foreground">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                  Đang có đề nghị đổi lịch ({selectedBooking.pendingRescheduleBy})
                </p>
                {selectedBooking.pendingRescheduleStart ? (
                  <p className="mt-1 tabular-nums text-muted-foreground">
                    Khung giờ mới:{" "}
                    {formatBookingTime(
                      selectedBooking.pendingRescheduleStart,
                      selectedBooking.pendingRescheduleEnd
                    )}
                  </p>
                ) : null}
                {selectedBooking.pendingRescheduleReason ? (
                  <p className="mt-0.5 text-muted-foreground">
                    Lý do: {selectedBooking.pendingRescheduleReason}
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </ContextInspector>

      <OrgBookingAssignDialog
        organizationId={organizationId}
        assignTarget={assignTarget}
        onClose={() => setAssignTarget(null)}
        onAssigned={handleAssigned}
      />
    </div>
  );
}

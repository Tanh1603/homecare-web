"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  Calendar,
  CalendarClock,
  CalendarOff,
  ChevronLeft,
  ChevronRight,
  Clock,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  technicianClientApi,
  type CalendarDayDto,
  type CalendarSlotDto,
  type ScheduleChangeRequestDto,
  type ScheduleRequestType,
} from "@/features/technician/api/technician.http";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";

const VN_TZ = "Asia/Ho_Chi_Minh";

function getVnNowParts(): { isoDate: string; localTime: string } {
  const now = new Date();
  const dateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VN_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = dateParts.find((p) => p.type === "year")?.value ?? "2026";
  const month = dateParts.find((p) => p.type === "month")?.value ?? "01";
  const day = dateParts.find((p) => p.type === "day")?.value ?? "01";

  const timeParts = new Intl.DateTimeFormat("en-GB", {
    timeZone: VN_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const hour = timeParts.find((p) => p.type === "hour")?.value ?? "00";
  const minute = timeParts.find((p) => p.type === "minute")?.value ?? "00";

  return {
    isoDate: `${year}-${month}-${day}`,
    localTime: `${hour}:${minute}`,
  };
}

function parseIsoUtc(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map((v) => Number.parseInt(v, 10));
  return new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
}

function formatIsoUtc(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function addDays(isoDate: string, days: number): string {
  const dt = parseIsoUtc(isoDate);
  dt.setUTCDate(dt.getUTCDate() + days);
  return formatIsoUtc(dt);
}

function mondayOfWeek(isoDate: string): string {
  const dt = parseIsoUtc(isoDate);
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon..6=Sat
  const diff = dow === 0 ? -6 : 1 - dow;
  dt.setUTCDate(dt.getUTCDate() + diff);
  return formatIsoUtc(dt);
}

function getWeekDates(mondayIso: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayIso, i));
}

function shortDowLabel(isoDate: string): string {
  const labels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  return labels[parseIsoUtc(isoDate).getUTCDay()] ?? "";
}

function dayNumber(isoDate: string): string {
  return String(parseIsoUtc(isoDate).getUTCDate());
}

function fullVietnameseDate(isoDate: string): string {
  const dt = parseIsoUtc(isoDate);
  const dowLabels = [
    "Chủ nhật",
    "Thứ 2",
    "Thứ 3",
    "Thứ 4",
    "Thứ 5",
    "Thứ 6",
    "Thứ 7",
  ];
  const dow = dowLabels[dt.getUTCDay()] ?? "";
  const d = String(dt.getUTCDate()).padStart(2, "0");
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const y = dt.getUTCFullYear();
  return `${dow}, ${d}/${m}/${y}`;
}

function formatWeekRangeHeader(mondayIso: string): string {
  const start = parseIsoUtc(mondayIso);
  const end = parseIsoUtc(addDays(mondayIso, 6));
  const fmt = (dt: Date) =>
    `${String(dt.getUTCDate()).padStart(2, "0")}/${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
  return `${fmt(start)} – ${fmt(end)}`;
}

function formatRequestTypeLabel(type: string): string {
  switch (type) {
    case "LEAVE":
      return "Xin nghỉ phép";
    case "SHIFT_CHANGE":
      return "Đổi giờ ca";
    case "EXTRA_HOURS":
      return "Đăng ký thêm giờ";
    default:
      return type;
  }
}

function formatExceptionLabel(type?: string | null): string | null {
  switch (type) {
    case "CUSTOM_HOURS":
      return "Đã đổi giờ ca";
    case "EXTRA_HOURS":
      return "Đã thêm giờ";
    case "UNAVAILABLE":
      return "Có ngoại lệ nghỉ";
    default:
      return null;
  }
}

const REQUEST_TYPE_OPTIONS: Array<{ value: ScheduleRequestType; label: string }> = [
  { value: "LEAVE", label: "Nghỉ phép" },
  { value: "SHIFT_CHANGE", label: "Đổi giờ ca" },
  { value: "EXTRA_HOURS", label: "Thêm giờ" },
];

export function TechnicianScheduleView() {
  const queryClient = useQueryClient();
  const initialToday = React.useMemo(() => getVnNowParts().isoDate, []);
  const [selectedDate, setSelectedDate] = React.useState(initialToday);
  const [weekStartDate, setWeekStartDate] = React.useState(() => mondayOfWeek(initialToday));
  const [showRequestDialog, setShowRequestDialog] = React.useState(false);

  const weekEndDate = React.useMemo(() => addDays(weekStartDate, 6), [weekStartDate]);
  const weekDates = React.useMemo(() => getWeekDates(weekStartDate), [weekStartDate]);

  const calendarQuery = useQuery({
    queryKey: ["technician-calendar", weekStartDate, weekEndDate],
    queryFn: () => technicianClientApi.getMyCalendar(weekStartDate, weekEndDate),
    staleTime: 30_000,
  });

  const requestsQuery = useQuery({
    queryKey: ["technician-schedule-requests"],
    queryFn: () => technicianClientApi.listScheduleRequests(),
    staleTime: 30_000,
  });

  const cancelMut = useMutation({
    mutationFn: (requestId: string) => technicianClientApi.cancelScheduleRequest(requestId),
    onSuccess: (cancelled) => {
      queryClient.setQueryData<ScheduleChangeRequestDto[]>(
        ["technician-schedule-requests"],
        (prev = []) => prev.map((item) => (item.id === cancelled.id ? cancelled : item))
      );
      toast.success("Đã hủy yêu cầu đang chờ duyệt.");
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể hủy yêu cầu.");
    },
  });

  const daysByDate = React.useMemo(() => {
    const map = new Map<string, CalendarDayDto>();
    for (const day of calendarQuery.data?.days ?? []) {
      map.set(day.date, day);
    }
    return map;
  }, [calendarQuery.data?.days]);

  const selectedDayData = daysByDate.get(selectedDate);
  const scheduleRequests = requestsQuery.data ?? [];

  const handleSelectDate = (isoDate: string) => {
    setSelectedDate(isoDate);
    const targetMonday = mondayOfWeek(isoDate);
    if (targetMonday !== weekStartDate) {
      setWeekStartDate(targetMonday);
    }
  };

  const handlePrevWeek = () => {
    setWeekStartDate((prev) => addDays(prev, -7));
    setSelectedDate((prev) => addDays(prev, -7));
  };

  const handleNextWeek = () => {
    setWeekStartDate((prev) => addDays(prev, 7));
    setSelectedDate((prev) => addDays(prev, 7));
  };

  const handleJumpToday = () => {
    const today = getVnNowParts().isoDate;
    setSelectedDate(today);
    setWeekStartDate(mondayOfWeek(today));
  };

  const handleRefresh = () => {
    void calendarQuery.refetch();
    void requestsQuery.refetch();
  };

  const scheduleNow = getVnNowParts();
  const isPastSlot = (slot: CalendarSlotDto) =>
    selectedDate < scheduleNow.isoDate ||
    (selectedDate === scheduleNow.isoDate &&
      slot.localEndTime.slice(0, 5) <= scheduleNow.localTime);

  const appliedException = formatExceptionLabel(selectedDayData?.exceptionType);
  const hasPastSlot = (selectedDayData?.slots ?? []).some(isPastSlot);
  const isRefreshing = calendarQuery.isFetching || requestsQuery.isFetching;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      {/* Left column: Week calendar + Selected day shifts */}
      <div className="flex flex-col gap-5">
        <Card className="overflow-hidden border-border">
          <CardContent className="space-y-4 p-5">
            {/* Organization-managed banner */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <Building2 className="size-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-bold text-foreground">
                    Lịch do tổ chức phân công
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Thay đổi cần quản lý duyệt.
                  </p>
                </div>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={handleRefresh}
                disabled={isRefreshing}
              >
                <RefreshCw
                  data-icon="inline-start"
                  className={isRefreshing ? "animate-spin" : undefined}
                />
                Làm mới
              </Button>
            </div>

            {/* Week navigation bar */}
            <div className="flex items-center justify-between gap-2 rounded-lg bg-surface-secondary px-2 py-1.5">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handlePrevWeek}
                aria-label="Tuần trước"
              >
                <ChevronLeft className="size-4" />
              </Button>

              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-foreground tabular-nums">
                  {formatWeekRangeHeader(weekStartDate)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleJumpToday}
                  className="h-7 px-2.5 text-xs font-semibold text-primary-text hover:text-primary-text"
                >
                  Hôm nay
                </Button>
              </div>

              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={handleNextWeek}
                aria-label="Tuần sau"
              >
                <ChevronRight className="size-4" />
              </Button>
            </div>

            {/* 7-day strip with real dates + shift indicators */}
            <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
              {weekDates.map((isoDate) => {
                const isSelected = selectedDate === isoDate;
                const isToday = isoDate === scheduleNow.isoDate;
                const dayInfo = daysByDate.get(isoDate);
                const hasShift =
                  dayInfo?.dayStatus === "WORKING" || dayInfo?.dayStatus === "BOOKED";
                const isOff = dayInfo?.dayStatus === "OFF";

                const dotClass = isSelected
                  ? "bg-white"
                  : hasShift
                    ? "bg-emerald-500"
                    : isOff
                      ? "bg-amber-500"
                      : "bg-muted-foreground/30";

                return (
                  <button
                    key={isoDate}
                    type="button"
                    onClick={() => handleSelectDate(isoDate)}
                    aria-pressed={isSelected}
                    className={cn(
                      "flex flex-col items-center justify-center gap-1 rounded-xl py-2.5 transition-colors cursor-pointer",
                      isSelected
                        ? "bg-primary text-primary-foreground shadow-xs"
                        : "bg-surface-secondary text-foreground hover:bg-secondary",
                      isToday && !isSelected && "ring-1 ring-primary/60"
                    )}
                  >
                    <span
                      className={cn(
                        "text-[11px] font-medium",
                        isSelected ? "text-primary-foreground/85" : "text-muted-foreground"
                      )}
                    >
                      {shortDowLabel(isoDate)}
                    </span>
                    <span className="text-sm font-bold tabular-nums">
                      {dayNumber(isoDate)}
                    </span>
                    <span className={cn("size-1.5 rounded-full", dotClass)} aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 pt-1 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-emerald-500" />
                Có ca làm việc
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-amber-500" />
                Ngày nghỉ
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-muted-foreground/30" />
                Chưa xếp ca
              </span>
            </div>
          </CardContent>
        </Card>

        {/* Selected day detail */}
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-bold text-foreground">
              {fullVietnameseDate(selectedDate)}
            </h2>
            {selectedDayData && (selectedDayData.bookingCount ?? 0) > 0 ? (
              <Badge variant="secondary" className="tabular-nums">
                Lịch đã phân công trong ngày · {selectedDayData.bookingCount}
              </Badge>
            ) : null}
          </div>

          {appliedException ? (
            <div className="rounded-lg border border-border bg-surface-secondary px-3.5 py-2.5 text-xs text-muted-foreground">
              <p className="font-medium text-foreground">
                {[appliedException, selectedDayData?.exceptionReason?.trim()]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {hasPastSlot ? (
                <p className="mt-0.5 text-muted-foreground">
                  Ca đã qua được giữ trong lịch sử
                </p>
              ) : null}
            </div>
          ) : null}

          {calendarQuery.isLoading && !calendarQuery.data ? (
            <div className="flex flex-col gap-3">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : calendarQuery.isError ? (
            <ErrorState
              title="Không thể tải lịch làm việc"
              onRetry={() => void calendarQuery.refetch()}
            />
          ) : !selectedDayData || selectedDayData.slots.length === 0 ? (
            selectedDayData?.dayStatus === "OFF" ? (
              <EmptyState
                icon={CalendarOff}
                title="Ngày nghỉ"
                description="Bạn không có ca làm việc nào được phân công trong ngày này."
              />
            ) : (
              <EmptyState
                icon={Calendar}
                title="Chưa có ca làm việc"
                description="Tổ chức chưa xếp ca cho ngày đã chọn."
              />
            )
          ) : (
            <div className="flex flex-col gap-3">
              {selectedDayData.slots.map((slot) => {
                const past = isPastSlot(slot);
                const slotLabel = past
                  ? "Ca đã qua"
                  : slot.projected
                    ? "Ca theo kế hoạch"
                    : "Ca làm việc";
                return (
                  <Card
                    key={slot.windowId ?? `${slot.startsAt}-${slot.endsAt}`}
                    className={cn(past && "opacity-75")}
                  >
                    <CardContent className="flex flex-col gap-2 py-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock
                            className={cn(
                              "size-4",
                              past ? "text-muted-foreground" : "text-primary-text"
                            )}
                            aria-hidden="true"
                          />
                          <span className="text-sm font-semibold text-foreground">
                            {slotLabel}
                          </span>
                        </div>
                        {!past && !slot.projected ? (
                          <StatusBadge status={slot.status} />
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xl font-bold tracking-tight text-foreground tabular-nums">
                          {slot.localStartTime.slice(0, 5)} – {slot.localEndTime.slice(0, 5)}
                        </p>
                        {slot.allocatedBookingId ? (
                          <Button asChild size="sm" variant="outline">
                            <Link href={`/technician/jobs/${slot.allocatedBookingId}`}>
                              Xem công việc
                            </Link>
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right column: Request change CTA + Submitted requests */}
      <div className="flex flex-col gap-4">
        <Card className="border-primary/25 bg-accent/25">
          <CardContent className="flex flex-col gap-3 p-4">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <CalendarClock className="size-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-foreground">
                  Yêu cầu điều chỉnh lịch
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  Gửi yêu cầu nghỉ phép, đổi giờ ca hoặc đăng ký thêm giờ đến quản lý tổ chức.
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => setShowRequestDialog(true)}
              className="w-full"
            >
              Tạo yêu cầu điều chỉnh lịch
            </Button>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-foreground">
              Yêu cầu đã gửi ({scheduleRequests.length})
            </h2>
          </div>

          {requestsQuery.isLoading ? (
            <div className="flex flex-col gap-2.5">
              <Skeleton className="h-24 w-full rounded-xl" />
              <Skeleton className="h-24 w-full rounded-xl" />
            </div>
          ) : requestsQuery.isError ? (
            <ErrorState
              title="Không thể tải yêu cầu đổi lịch"
              onRetry={() => void requestsQuery.refetch()}
            />
          ) : scheduleRequests.length === 0 ? (
            <Card>
              <CardContent className="py-6 text-center text-xs text-muted-foreground">
                Chưa có yêu cầu nghỉ phép hoặc đổi ca nào.
              </CardContent>
            </Card>
          ) : (
            <div className="flex flex-col gap-2.5">
              {scheduleRequests.map((req) => (
                <Card key={req.id}>
                  <CardContent className="flex flex-col gap-1.5 py-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-foreground">
                        {formatRequestTypeLabel(req.requestType)}
                      </span>
                      <StatusBadge status={req.status} />
                    </div>

                    <p className="text-xs font-medium text-muted-foreground tabular-nums">
                      {req.fromDate === req.toDate
                        ? req.fromDate
                        : `${req.fromDate} → ${req.toDate}`}
                    </p>

                    {req.requestedStartTime && req.requestedEndTime ? (
                      <p className="text-xs text-foreground tabular-nums">
                        Khung giờ đề xuất: {req.requestedStartTime.slice(0, 5)} –{" "}
                        {req.requestedEndTime.slice(0, 5)}
                      </p>
                    ) : null}

                    {req.reason ? (
                      <p className="text-xs text-muted-foreground">Lý do: {req.reason}</p>
                    ) : null}

                    {req.reviewNote ? (
                      <p className="rounded-md bg-surface-secondary px-2.5 py-1.5 text-xs text-muted-foreground">
                        Phản hồi quản lý: {req.reviewNote}
                      </p>
                    ) : null}

                    {req.status === "PENDING" ? (
                      <div className="flex justify-end pt-1">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={cancelMut.isPending}
                          onClick={() => cancelMut.mutate(req.id)}
                          className="h-7 px-2 text-xs text-destructive-text hover:bg-destructive/10 hover:text-destructive-text"
                        >
                          <X className="size-3.5" aria-hidden="true" />
                          Hủy yêu cầu
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </div>

      {showRequestDialog ? (
        <ScheduleChangeRequestDialog
          open={showRequestDialog}
          initialDate={selectedDate}
          onOpenChange={setShowRequestDialog}
          onCreated={(created) => {
            queryClient.setQueryData<ScheduleChangeRequestDto[]>(
              ["technician-schedule-requests"],
              (prev = []) => [created, ...prev.filter((item) => item.id !== created.id)]
            );
            setShowRequestDialog(false);
            toast.success("Đã gửi. Lịch cập nhật sau khi quản lý duyệt.");
          }}
        />
      ) : null}
    </div>
  );
}

function ScheduleChangeRequestDialog({
  open,
  initialDate,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  initialDate: string;
  onOpenChange: (open: boolean) => void;
  onCreated: (created: ScheduleChangeRequestDto) => void;
}) {
  const [requestType, setRequestType] = React.useState<ScheduleRequestType>("LEAVE");
  const [fromDate, setFromDate] = React.useState(() => {
    const today = getVnNowParts().isoDate;
    return initialDate >= today ? initialDate : today;
  });
  const [toDate, setToDate] = React.useState("");
  const [startTime, setStartTime] = React.useState("08:00");
  const [endTime, setEndTime] = React.useState("17:00");
  const [reason, setReason] = React.useState("");
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const submitMut = useMutation({
    mutationFn: () => {
      const trimmedFrom = fromDate.trim();
      const trimmedTo = toDate.trim() || trimmedFrom;
      const needsTimes = requestType !== "LEAVE";
      const normalizeTime = (val: string) =>
        val.trim().length === 5 ? `${val.trim()}:00` : val.trim();

      return technicianClientApi.submitScheduleRequest({
        requestType,
        fromDate: trimmedFrom,
        toDate: trimmedTo,
        requestedStartTime: needsTimes ? normalizeTime(startTime) : null,
        requestedEndTime: needsTimes ? normalizeTime(endTime) : null,
        reason: reason.trim() || null,
      });
    },
    onSuccess: (created) => {
      setReason("");
      onCreated(created);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể gửi yêu cầu điều chỉnh lịch."
      );
    },
  });

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const today = getVnNowParts().isoDate;
    const trimmedFrom = fromDate.trim();
    const trimmedTo = toDate.trim() || trimmedFrom;
    const needsTimes = requestType !== "LEAVE";

    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedFrom)) {
      setValidationError("Ngày bắt đầu phải đúng định dạng YYYY-MM-DD.");
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmedTo)) {
      setValidationError("Ngày kết thúc phải đúng định dạng YYYY-MM-DD.");
      return;
    }
    if (trimmedFrom < today) {
      setValidationError("Chọn từ hôm nay trở đi.");
      return;
    }
    if (trimmedTo < trimmedFrom) {
      setValidationError("Ngày kết thúc phải lớn hơn hoặc bằng ngày bắt đầu.");
      return;
    }
    if (needsTimes) {
      const timeRe = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;
      if (!timeRe.test(startTime.trim()) || !timeRe.test(endTime.trim())) {
        setValidationError("Giờ bắt đầu/kết thúc phải đúng định dạng HH:mm.");
        return;
      }
      if (endTime.trim().slice(0, 5) <= startTime.trim().slice(0, 5)) {
        setValidationError("Giờ kết thúc phải sau giờ bắt đầu.");
        return;
      }
    }

    setValidationError(null);
    submitMut.mutate();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gửi yêu cầu điều chỉnh lịch</DialogTitle>
          <DialogDescription>
            Chọn loại yêu cầu, ngày áp dụng và lý do gửi quản lý tổ chức xét duyệt.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          <div className="space-y-1.5">
            <Label>Loại yêu cầu</Label>
            <div className="flex flex-wrap gap-2">
              {REQUEST_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setRequestType(opt.value)}
                  className={cn(
                    "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    requestType === opt.value
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-surface text-foreground hover:bg-secondary"
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="sched-from-date">Từ ngày</Label>
              <Input
                id="sched-from-date"
                type="date"
                value={fromDate}
                min={getVnNowParts().isoDate}
                onChange={(e) => {
                  const val = e.target.value;
                  setFromDate(val);
                  if (toDate && toDate < val) setToDate(val);
                }}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="sched-to-date">Đến ngày (để trống = cùng ngày)</Label>
              <Input
                id="sched-to-date"
                type="date"
                value={toDate}
                min={fromDate || getVnNowParts().isoDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
          </div>

          {requestType !== "LEAVE" ? (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="sched-start-time">Giờ bắt đầu</Label>
                <Input
                  id="sched-start-time"
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sched-end-time">Giờ kết thúc</Label>
                <Input
                  id="sched-end-time"
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                />
              </div>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="sched-reason">Lý do gửi quản lý</Label>
            <Input
              id="sched-reason"
              placeholder="Nhập lý do ngắn gọn..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
            />
          </div>

          {validationError ? (
            <p className="text-xs font-medium text-destructive-text">{validationError}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitMut.isPending}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitMut.isPending}>
              {submitMut.isPending ? "Đang gửi..." : "Gửi yêu cầu"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

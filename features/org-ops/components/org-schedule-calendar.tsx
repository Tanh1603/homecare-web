"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  History,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { OrgTechnicianItem } from "../api/org-ops.adapter";
import {
  orgOpsHttpApi,
  type CalendarDayItem,
  type ScheduleAuditItem,
  type ScheduleExceptionItem,
  type ScheduleWindowItem,
  type TechnicianCalendarRow,
  type WeeklyScheduleOverview,
} from "../api/org-ops.http";
import { getServiceCategoryLabel } from "../lib/service-labels";
import {
  buildCategoryLookup,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";
import { OrgScheduleRequestsPanel } from "./org-schedule-requests-panel";
import { TechnicianFormDrawer } from "./technician-form-drawer";
import { TechnicianScheduleExceptionsTab } from "./technician-schedule-exceptions-tab";
import { TechnicianWeeklyScheduleEditor } from "./technician-weekly-schedule-editor";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card } from "@/shared/ui/card";
import { ContextInspector } from "@/shared/ui/context-inspector";
import { FormField, FormSection } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/shared/ui/tabs";
import { formatDateTime } from "@/shared/lib/utils";

type CalendarViewMode = "day" | "week" | "month";

const DOW_LABELS: Record<string, string> = {
  MONDAY: "T2",
  TUESDAY: "T3",
  WEDNESDAY: "T4",
  THURSDAY: "T5",
  FRIDAY: "T6",
  SATURDAY: "T7",
  SUNDAY: "CN",
};

function parseIso(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function todayIso(): string {
  return formatIso(new Date());
}

function addDays(d: Date, delta: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + delta);
}

function startOfWeekMonday(d: Date): Date {
  const diff = (d.getDay() + 6) % 7;
  return addDays(d, -diff);
}

function computeRange(anchorIso: string, mode: CalendarViewMode): { from: string; to: string } {
  const d = parseIso(anchorIso);
  if (mode === "day") return { from: formatIso(d), to: formatIso(d) };
  if (mode === "month") {
    return {
      from: formatIso(new Date(d.getFullYear(), d.getMonth(), 1)),
      to: formatIso(new Date(d.getFullYear(), d.getMonth() + 1, 0)),
    };
  }
  const mon = startOfWeekMonday(d);
  return { from: formatIso(mon), to: formatIso(addDays(mon, 6)) };
}

function formatShortDayHeader(iso: string): string {
  const d = parseIso(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
}

function dayCellTone(day: CalendarDayItem): string {
  if (day.dayStatus === "BOOKED") return "border-info/40 bg-info/15 text-foreground hover:border-info";
  if (day.dayStatus === "WORKING") return "border-success/40 bg-success/15 text-foreground hover:border-success";
  if (day.dayStatus === "OFF") return "border-destructive/30 bg-destructive/10 text-destructive hover:border-destructive/60";
  return "border-border/60 bg-muted/35 text-muted-foreground hover:border-border";
}

const SLOT_SOURCE_LABELS: Record<string, string> = {
  RECURRING: "Lịch tuần",
  MANUAL: "Thủ công",
};

const SLOT_STATUS_LABELS: Record<string, string> = {
  AVAILABLE: "Còn trống",
  BOOKED: "Đã đặt",
  BLOCKED: "Tạm khóa",
};

const SCHEDULE_AUDIT_LABELS: Record<string, string> = {
  WEEKLY_SCHEDULE_SAVED: "Cập nhật lịch tuần",
  WEEKLY_SCHEDULE_ENDED: "Kết thúc lịch tuần",
  EXCEPTION_UPSERTED: "Cập nhật ngày ngoại lệ",
  EXCEPTION_DELETED: "Xóa ngày ngoại lệ",
  MANUAL_SLOT_CREATED: "Thêm khung giờ thủ công",
  MANUAL_SLOT_UPDATED: "Sửa khung giờ thủ công",
  MANUAL_SLOT_DELETED: "Xóa khung giờ thủ công",
  SCHEDULE_REQUEST_APPROVED: "Duyệt yêu cầu đổi lịch",
  SCHEDULE_REQUEST_REJECTED: "Từ chối yêu cầu đổi lịch",
};

function mergeConsecutiveDisplaySlots(
  slots: CalendarDayItem["slots"]
): Array<{ start: string; end: string }> {
  const ordered = [...slots].sort((a, b) => a.localStartTime.localeCompare(b.localStartTime));
  const merged: Array<{ start: string; end: string }> = [];
  for (const s of ordered) {
    const prev = merged[merged.length - 1];
    if (prev && s.localStartTime <= prev.end) {
      if (s.localEndTime > prev.end) prev.end = s.localEndTime;
    } else {
      merged.push({ start: s.localStartTime, end: s.localEndTime });
    }
  }
  return merged;
}

function dayCellSummary(day: CalendarDayItem): { primary: string; secondary?: string } {
  const merged = mergeConsecutiveDisplaySlots(day.slots);
  if (day.dayStatus === "BOOKED") {
    const span =
      merged.length === 1
        ? `${merged[0].start}–${merged[0].end}`
        : merged.length > 1
          ? `${merged[0].start}–${merged[merged.length - 1].end}`
          : undefined;
    return {
      primary: `${day.bookingCount} booking`,
      secondary: span,
    };
  }
  if (day.dayStatus === "WORKING") {
    if (merged.length === 0) return { primary: "Có ca" };
    if (merged.length === 1) {
      return {
        primary: merged[0].start,
        secondary: merged[0].end,
      };
    }
    return {
      primary: merged[0].start,
      secondary: `${merged[merged.length - 1].end} (${merged.length} ca)`,
    };
  }
  if (day.dayStatus === "OFF") {
    return { primary: day.exceptionType === "UNAVAILABLE" ? "Nghỉ phép" : "Nghỉ" };
  }
  return { primary: "—" };
}

export function OrgScheduleCalendar({
  organizationId,
  canManage,
  rosterTechnicians = [],
  initialSelectedTechnician = null,
  selectedTechnicianId = null,
  onSelectTechnician,
}: {
  organizationId: string;
  canManage: boolean;
  rosterTechnicians?: OrgTechnicianItem[];
  initialSelectedTechnician?: OrgTechnicianItem | null;
  selectedTechnicianId?: string | null;
  onSelectTechnician?: (id: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function updateRange(patch: Record<string, string>) {
    const next = new URLSearchParams(searchParams?.toString());
    Object.entries(patch).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    router.replace(`${pathname}?${next}`, { scroll: false });
  }

  const rawMode = searchParams?.get("scale");
  const viewMode: CalendarViewMode = rawMode === "day" || rawMode === "month" ? rawMode : "week";
  const setViewMode = (scale: CalendarViewMode) => updateRange({ scale, from: "", to: "" });
  const dateParam = (key: string) => {
    const value = searchParams?.get(key) ?? "";
    return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "";
  };
  const anchorDate = dateParam("anchor") || todayIso();
  const setAnchorDate = (anchor: string) => updateRange({ anchor, from: "", to: "" });
  const customFrom = dateParam("from");
  const customTo = dateParam("to");

  const [keyword, setKeyword] = React.useState("");
  const [filterTechId, setFilterTechId] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState("ALL");
  const [roster, setRoster] = React.useState<OrgTechnicianItem[]>(rosterTechnicians);

  const [formDrawerOpen, setFormDrawerOpen] = React.useState(false);
  const [editTarget, setEditTarget] = React.useState<OrgTechnicianItem | null>(null);

  const [manualInspectorTech, setManualInspectorTech] = React.useState<TechnicianCalendarRow | null>(null);
  const [inspectorDate, setInspectorDate] = React.useState<string | null>(null);
  const [inspectorDayFallback, setInspectorDayFallback] = React.useState<CalendarDayItem | null>(null);
  const [inspectorTab, setInspectorTab] = React.useState<string>("weekly");
  const [audits, setAudits] = React.useState<ScheduleAuditItem[]>([]);
  const [schedules, setSchedules] = React.useState<ScheduleWindowItem[]>([]);
  const [weeklyOverview, setWeeklyOverview] = React.useState<WeeklyScheduleOverview | null>(null);
  const [scheduleExceptions, setScheduleExceptions] = React.useState<ScheduleExceptionItem[]>([]);
  const [loadingDetail, setLoadingDetail] = React.useState(false);

  const [scheduleDate, setScheduleDate] = React.useState(todayIso);
  const [startTime, setStartTime] = React.useState("08:00:00");
  const [endTime, setEndTime] = React.useState("17:00:00");
  const [savingWindow, setSavingWindow] = React.useState(false);

  const activeRange = React.useMemo(() => {
    if (customFrom && customTo && customTo >= customFrom) return { from: customFrom, to: customTo };
    return computeRange(anchorDate, viewMode);
  }, [anchorDate, viewMode, customFrom, customTo]);

  const [debouncedKeyword, setDebouncedKeyword] = React.useState(keyword);
  React.useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedKeyword(keyword), 250);
    return () => window.clearTimeout(timer);
  }, [keyword]);

  const categoriesQuery = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categoriesQuery.data),
    [categoriesQuery.data]
  );

  const pendingRequestsQuery = useQuery({
    queryKey: ["org", organizationId, "schedule-requests", "PENDING"],
    queryFn: () => orgOpsHttpApi.listOrganizationScheduleRequests(organizationId, "PENDING"),
  });

  const calendarQuery = useQuery({
    queryKey: [
      "org",
      organizationId,
      "schedule-calendar",
      activeRange.from,
      activeRange.to,
      filterTechId,
      debouncedKeyword,
      statusFilter,
    ],
    queryFn: () =>
      orgOpsHttpApi.getOrganizationCalendar(organizationId, {
        from: activeRange.from,
        to: activeRange.to,
        technicianId: filterTechId || undefined,
        keyword: debouncedKeyword || undefined,
        status: statusFilter,
      }),
  });

  React.useEffect(() => {
    if (calendarQuery.error) {
      toast.error(
        calendarQuery.error instanceof Error
          ? calendarQuery.error.message
          : "Không thể tải lịch làm việc tổ chức"
      );
    }
  }, [calendarQuery.error]);

  const fetchCalendar = React.useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["org", organizationId, "schedule-calendar"] }),
      queryClient.invalidateQueries({ queryKey: ["org", organizationId, "schedule-requests"] }),
      queryClient.invalidateQueries({ queryKey: ["org-calendar", organizationId] }),
      queryClient.invalidateQueries({ queryKey: ["org-booking-assignment", organizationId] }),
    ]);
  }, [organizationId, queryClient]);

  const loadTechnicianBundle = React.useCallback(
    async (techId: string) => {
      setLoadingDetail(true);
      try {
        const [auditList, windows, overview, exceptions] = await Promise.all([
          orgOpsHttpApi.listTechnicianScheduleAudits(organizationId, techId),
          orgOpsHttpApi.listTechnicianSchedules(organizationId, techId).catch(() => [] as ScheduleWindowItem[]),
          orgOpsHttpApi.getTechnicianWeeklySchedule(organizationId, techId).catch(() => null),
          orgOpsHttpApi.listTechnicianScheduleExceptions(organizationId, techId).catch(() => [] as ScheduleExceptionItem[]),
        ]);
        setAudits(auditList);
        setSchedules(windows);
        setWeeklyOverview(overview);
        setScheduleExceptions(exceptions);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Không thể tải chi tiết lịch KTV");
      } finally {
        setLoadingDetail(false);
      }
    },
    [organizationId]
  );

  const openInspector = React.useCallback(
    (row: TechnicianCalendarRow, day: CalendarDayItem | null) => {
      setManualInspectorTech(row);
      setInspectorDate(day?.date ?? null);
      setInspectorDayFallback(day);
      setInspectorTab(day ? "detail" : "weekly");
      onSelectTechnician?.(row.technicianId);
      void loadTechnicianBundle(row.technicianId);
    },
    [loadTechnicianBundle, onSelectTechnician]
  );

  const inspectorTech = React.useMemo<TechnicianCalendarRow | null>(() => {
    const activeTechId = selectedTechnicianId ?? manualInspectorTech?.technicianId ?? null;
    if (!activeTechId) return null;
    const liveRow = calendarQuery.data?.technicians.find((t) => t.technicianId === activeTechId);
    if (liveRow) return liveRow;
    if (manualInspectorTech && manualInspectorTech.technicianId === activeTechId) {
      return manualInspectorTech;
    }
    const fallbackTech =
      roster.find((t) => t.id === activeTechId) ??
      (initialSelectedTechnician?.id === activeTechId ? initialSelectedTechnician : null);
    if (!fallbackTech) return null;
    return {
      technicianId: fallbackTech.id,
      profileId: fallbackTech.profileId,
      fullName: fallbackTech.fullName,
      specialties: fallbackTech.specialties,
      status: fallbackTech.status,
      isOnline: fallbackTech.status === "ACTIVE",
      timezone: "Asia/Ho_Chi_Minh",
      days: [],
    };
  }, [
    calendarQuery.data?.technicians,
    initialSelectedTechnician,
    manualInspectorTech,
    roster,
    selectedTechnicianId,
  ]);

  const inspectorDay = React.useMemo<CalendarDayItem | null>(() => {
    if (!inspectorDate) return null;
    return (
      inspectorTech?.days.find((d) => d.date === inspectorDate) ??
      (inspectorDayFallback?.date === inspectorDate ? inspectorDayFallback : null)
    );
  }, [inspectorDate, inspectorDayFallback, inspectorTech]);

  const lastDeepLinkedTechIdRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!selectedTechnicianId || !inspectorTech) {
      lastDeepLinkedTechIdRef.current = null;
      return;
    }
    if (lastDeepLinkedTechIdRef.current === inspectorTech.technicianId) return;
    lastDeepLinkedTechIdRef.current = inspectorTech.technicianId;
    void loadTechnicianBundle(inspectorTech.technicianId);
  }, [inspectorTech, loadTechnicianBundle, selectedTechnicianId]);

  const calendar = calendarQuery.data ?? null;
  const loading = calendarQuery.isFetching;
  const pendingRequestCount = pendingRequestsQuery.data?.length ?? 0;

  function shiftRange(direction: -1 | 1) {
    const cur = parseIso(anchorDate);
    if (viewMode === "day") setAnchorDate(formatIso(addDays(cur, direction)));
    else if (viewMode === "week") setAnchorDate(formatIso(addDays(cur, direction * 7)));
    else setAnchorDate(formatIso(new Date(cur.getFullYear(), cur.getMonth() + direction, 1)));
  }

  async function handleAddManualWindow(e: React.FormEvent) {
    e.preventDefault();
    if (!inspectorTech) return;
    setSavingWindow(true);
    try {
      const startIso = new Date(`${scheduleDate}T${startTime}`).toISOString();
      const endIso = new Date(`${scheduleDate}T${endTime}`).toISOString();
      await orgOpsHttpApi.createTechnicianSchedule(organizationId, inspectorTech.technicianId, {
        startsAt: startIso,
        endsAt: endIso,
      });
      toast.success("Đã thêm khung giờ thủ công.");
      await Promise.all([loadTechnicianBundle(inspectorTech.technicianId), fetchCalendar()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể thêm khung giờ.");
    } finally {
      setSavingWindow(false);
    }
  }

  async function handleDeleteManualWindow(w: ScheduleWindowItem) {
    if (!inspectorTech) return;
    try {
      await orgOpsHttpApi.deleteTechnicianSchedule(
        organizationId,
        inspectorTech.technicianId,
        w.id,
        w.version
      );
      toast.success("Đã xóa khung giờ.");
      await Promise.all([loadTechnicianBundle(inspectorTech.technicianId), fetchCalendar()]);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể xóa khung giờ.");
    }
  }

  const headerDays = React.useMemo(() => {
    if (calendar?.technicians[0]?.days?.length) return calendar.technicians[0].days;
    const list: { date: string; dayOfWeek: string }[] = [];
    const jsDow = ["SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY"];
    const start = parseIso(activeRange.from);
    const end = parseIso(activeRange.to);
    for (let d = start; d <= end; d = addDays(d, 1)) {
      list.push({ date: formatIso(d), dayOfWeek: jsDow[d.getDay()] });
    }
    return list;
  }, [calendar, activeRange.from, activeRange.to]);

  const currentEditTech = React.useMemo<OrgTechnicianItem | null>(() => {
    if (!inspectorTech) return null;
    return (
      roster.find((t) => t.id === inspectorTech.technicianId) ?? {
        id: inspectorTech.technicianId,
        profileId: inspectorTech.profileId,
        fullName: inspectorTech.fullName,
        phone: "",
        specialty: inspectorTech.specialties[0] ?? "",
        specialties: inspectorTech.specialties,
        experienceYears: 2,
        rating: 5,
        status: inspectorTech.status,
      }
    );
  }, [inspectorTech, roster]);

  return (
    <div className="min-w-0 space-y-5">
      <Card className="p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-primary" />
            <div>
              <h2 className="text-base font-semibold text-foreground">
                Lịch làm việc kỹ thuật viên
              </h2>
              <p className="text-xs text-muted-foreground">
                Nguồn lịch thống nhất (Asia/Ho_Chi_Minh) · Hiển thị cả lịch dự kiến vượt{" "}
                {calendar?.horizonDays ?? 30} ngày
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void fetchCalendar()}
              disabled={loading}
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Làm mới
            </Button>
            {canManage ? (
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setEditTarget(null);
                  setFormDrawerOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Thêm kỹ thuật viên
              </Button>
            ) : null}
          </div>
        </div>

        <div className="grid gap-3 md:grid-cols-12">
          <div className="relative min-w-0 md:col-span-6 xl:col-span-4">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              aria-label="Tìm kỹ thuật viên"
              placeholder="Tìm tên hoặc mã kỹ thuật viên..."
              className="pl-9"
            />
          </div>

          <div className="min-w-0 md:col-span-6 xl:col-span-3">
            <NativeSelect
              aria-label="Lọc theo kỹ thuật viên"
              value={filterTechId}
              onChange={(e) => setFilterTechId(e.target.value)}
            >
              <NativeSelectOption value="">Tất cả kỹ thuật viên</NativeSelectOption>
              {(roster.some((t) => t.status === "ACTIVE")
                ? roster
                    .filter((t) => t.status === "ACTIVE")
                    .map((t) => ({ id: t.id, name: t.fullName }))
                : (calendar?.technicians ?? []).map((t) => ({
                    id: t.technicianId,
                    name: t.fullName,
                  }))
              ).map((technician) => (
                <NativeSelectOption key={technician.id} value={technician.id}>
                  {technician.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>

          <div className="min-w-0 md:col-span-6 xl:col-span-2">
            <NativeSelect
              aria-label="Lọc theo trạng thái lịch"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <NativeSelectOption value="ALL">Tất cả trạng thái</NativeSelectOption>
              <NativeSelectOption value="HAS_SHIFT">Có ca làm việc</NativeSelectOption>
              <NativeSelectOption value="AVAILABLE">Còn trống</NativeSelectOption>
              <NativeSelectOption value="BOOKED">Có booking</NativeSelectOption>
              <NativeSelectOption value="OFF">Nghỉ</NativeSelectOption>
              <NativeSelectOption value="UNSCHEDULED">Chưa có ca</NativeSelectOption>
            </NativeSelect>
          </div>

          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-1.5 md:col-span-6 xl:col-span-3">
            <Input
              type="date"
              aria-label="Từ ngày"
              value={customFrom || activeRange.from}
              onChange={(e) => {
                const from = e.target.value;
                updateRange({
                  from,
                  to: from
                    ? customTo && customTo >= from
                      ? customTo
                      : formatIso(addDays(parseIso(from), 6))
                    : "",
                });
              }}
              className="min-w-0 w-full text-xs"
            />
            <span className="text-xs text-muted-foreground">→</span>
            <Input
              type="date"
              aria-label="Đến ngày"
              value={customTo || activeRange.to}
              min={customFrom || activeRange.from}
              onChange={(e) => updateRange({ from: customFrom || activeRange.from, to: e.target.value })}
              className="min-w-0 w-full text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3">
          <div className="flex items-center gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => shiftRange(-1)} aria-label="Khoảng trước">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-32.5 text-center text-sm font-semibold tabular-nums">
              {formatShortDayHeader(activeRange.from)}
              {activeRange.from !== activeRange.to ? ` – ${formatShortDayHeader(activeRange.to)}` : ""}
            </span>
            <Button type="button" size="sm" variant="outline" onClick={() => shiftRange(1)} aria-label="Khoảng sau">
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setAnchorDate(todayIso())}>
              Hôm nay
            </Button>
          </div>

          <div className="inline-flex rounded-lg border border-border bg-muted/40 p-0.5">
            {(
              [
                { id: "day", label: "Ngày" },
                { id: "week", label: "Tuần" },
                { id: "month", label: "Tháng" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setViewMode(opt.id)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  viewMode === opt.id && !customFrom
                    ? "bg-background text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {calendarQuery.error ? (
          <div role="alert" className="space-y-2 p-4">
            <p>Không thể tải lịch. Kiểm tra kết nối và thử lại.</p>
            <Button onClick={() => void fetchCalendar()} variant="outline">
              Tải lại
            </Button>
          </div>
        ) : loading ? (
          <div className="p-4 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-16 w-full" />
            <Skeleton className="h-16 w-full" />
          </div>
        ) : !calendar || calendar.technicians.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <SlidersHorizontal className="mx-auto h-8 w-8 text-muted-foreground" />
            <p className="text-sm font-medium text-foreground">Không có kỹ thuật viên phù hợp bộ lọc</p>
            <p className="text-xs text-muted-foreground">
              Thử đổi khoảng ngày, từ khóa tìm kiếm hoặc trạng thái lịch.
            </p>
          </div>
        ) : (
          <div className="hidden overflow-x-auto xl:block">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  <th className="sticky left-0 z-10 min-w-52.5 bg-card px-4 py-2.5 text-left font-semibold text-foreground">
                    Kỹ thuật viên
                  </th>
                  {headerDays.map((d) => (
                    <th key={d.date} className="min-w-21 px-1.5 py-2.5 text-center font-semibold text-muted-foreground">
                      <div>{DOW_LABELS[d.dayOfWeek] ?? d.dayOfWeek}</div>
                      <div className="text-xs font-normal tabular-nums">{formatShortDayHeader(d.date)}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {calendar.technicians.map((row) => (
                  <tr key={row.technicianId} className="hover:bg-muted/15">
                    <td className="sticky left-0 z-10 bg-card px-4 py-3 align-middle">
                      <button type="button" onClick={() => openInspector(row, row.days[0] ?? null)} className="text-left group">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-foreground group-hover:text-primary">{row.fullName}</span>
                          <StatusBadge status={row.status} />
                          <span
                            className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-xs font-medium ${
                              row.isOnline ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"
                            }`}
                          >
                            <span className={`h-1.5 w-1.5 rounded-full ${row.isOnline ? "bg-success" : "bg-muted-foreground"}`} />
                            {row.isOnline ? "Online" : "Offline"}
                          </span>
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          {row.specialties.map((s) => getServiceCategoryLabel(s, categoryLookup)).join(", ") || "Đa năng"}
                        </div>
                      </button>
                    </td>
                    {row.days.map((day) => {
                      const summary = dayCellSummary(day);
                      return (
                        <td key={day.date} className="p-1.5 align-middle">
                          <button
                            type="button"
                            onClick={() => openInspector(row, day)}
                            className={`w-full min-h-13.5 rounded-lg border px-1.5 py-1.5 text-center transition-colors ${dayCellTone(day)}`}
                          >
                            <div className="font-semibold leading-tight tabular-nums">{summary.primary}</div>
                            {summary.secondary ? (
                              <div className="mt-0.5 text-xs opacity-80 tabular-nums">{summary.secondary}</div>
                            ) : null}
                            {day.projected ? (
                              <div className="mt-0.5 text-xs uppercase tracking-wide opacity-70">Dự kiến</div>
                            ) : null}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-4 border-t border-border bg-muted/20 px-4 py-2.5 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-success/70" />Có ca (còn trống)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-info/70" />Có booking</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-destructive/60" />Nghỉ phép / Nghỉ tuần</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/30" />Không có ca</span>
        </div>
      </Card>

      {!loading && calendar && calendar.technicians.length > 0 ? (
        <section aria-label="Lịch theo ngày" className="space-y-4 xl:hidden">
          {headerDays.map((d) => (
            <div key={d.date} className="space-y-2">
              <h3 className="text-sm font-semibold text-foreground">
                {DOW_LABELS[d.dayOfWeek] ?? d.dayOfWeek} · {formatShortDayHeader(d.date)}
              </h3>
              <div className="grid min-w-0 gap-2 sm:grid-cols-2">
                {calendar.technicians.map((row) => {
                  const day = row.days.find((item) => item.date === d.date);
                  if (!day) return null;
                  const summary = dayCellSummary(day);
                  return (
                    <button
                      key={`${row.technicianId}-${d.date}`}
                      type="button"
                      onClick={() => openInspector(row, day)}
                      className={`flex min-h-14 w-full min-w-0 items-center justify-between gap-3 overflow-hidden rounded-lg border p-3 text-left text-sm ${dayCellTone(day)}`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold">{row.fullName}</span>
                          <StatusBadge status={row.status} />
                        </div>
                        <div className="truncate text-xs opacity-80">
                          {row.specialties.map((s) => getServiceCategoryLabel(s, categoryLookup)).join(", ") || "Đa năng"}
                        </div>
                      </div>
                      <div className="shrink-0 text-right tabular-nums">
                        <div className="font-semibold">{summary.primary}</div>
                        {summary.secondary ? <div className="text-xs opacity-80">{summary.secondary}</div> : null}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <ContextInspector
        open={Boolean(inspectorTech)}
        onClose={() => {
          setManualInspectorTech(null);
          setInspectorDate(null);
          setInspectorDayFallback(null);
          onSelectTechnician?.(null);
        }}
        title={inspectorTech ? `${inspectorTech.fullName}` : "Chi tiết kỹ thuật viên"}
        subtitle={
          inspectorDay
            ? `Ngày ${formatShortDayHeader(inspectorDay.date)} (${DOW_LABELS[inspectorDay.dayOfWeek] ?? inspectorDay.dayOfWeek}) · ${inspectorTech?.timezone ?? "Asia/Ho_Chi_Minh"}`
            : inspectorTech?.specialties.map((s) => getServiceCategoryLabel(s, categoryLookup)).join(", ") || "Asia/Ho_Chi_Minh"
        }
        className="max-w-2xl"
      >
        {inspectorTech ? (
          <div className="space-y-4">
            {canManage && currentEditTech ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/25 px-3 py-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={inspectorTech.status} />
                  <Badge variant={inspectorTech.isOnline ? "success" : "secondary"}>
                    {inspectorTech.isOnline ? "Online" : "Offline"}
                  </Badge>
                  <span className="text-muted-foreground">
                    {inspectorTech.specialties.map((s) => getServiceCategoryLabel(s, categoryLookup)).join(", ") || "Đa năng"}
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditTarget(currentEditTech);
                    setFormDrawerOpen(true);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Sửa hồ sơ
                </Button>
              </div>
            ) : null}

            <Tabs value={inspectorTab} onValueChange={setInspectorTab} className="space-y-4">
              <TabsList className="grid w-full grid-cols-4">
                <TabsTrigger value="detail">Ngày & Việc</TabsTrigger>
                <TabsTrigger value="weekly">Lịch tuần</TabsTrigger>
                <TabsTrigger value="exceptions">Ngoại lệ ({scheduleExceptions.length})</TabsTrigger>
                <TabsTrigger value="windows">Thủ công & Log</TabsTrigger>
              </TabsList>

              <TabsContent value="detail" className="space-y-3">
                {inspectorDay ? (
                  <>
                    <div className="rounded-lg border border-border bg-muted/25 p-3 text-xs">
                      <div className="font-semibold text-foreground">
                        Trạng thái:{" "}
                        {({
                          HAS_SHIFT: "Có ca làm việc",
                          AVAILABLE: "Còn trống",
                          BOOKED: "Có lịch hẹn",
                          OFF: "Nghỉ",
                          UNSCHEDULED: "Chưa có ca",
                        } as Record<string, string>)[inspectorDay.dayStatus] ?? inspectorDay.dayStatus}
                        {inspectorDay.projected ? " (Dự kiến)" : ""}
                      </div>
                      {inspectorDay.exceptionReason ? (
                        <div className="mt-0.5 text-muted-foreground">Lý do ngoại lệ: {inspectorDay.exceptionReason}</div>
                      ) : null}
                    </div>
                    {inspectorDay.slots.length === 0 ? (
                      <p className="py-3 text-xs text-muted-foreground">Không có ca làm việc nào trong ngày này.</p>
                    ) : (
                      <div className="space-y-2">
                        {inspectorDay.slots.map((slot, idx) => (
                          <div
                            key={slot.windowId ?? `${slot.startsAt}-${idx}`}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border p-3 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 font-semibold text-foreground tabular-nums">
                                <Clock className="h-3.5 w-3.5 text-primary" />
                                {slot.localStartTime} – {slot.localEndTime}
                              </div>
                              <div className="text-muted-foreground">
                                Nguồn: {SLOT_SOURCE_LABELS[slot.source] ?? slot.source}
                                {slot.allocatedBookingId ? (
                                  <>
                                    {" · "}
                                    <Link
                                      href={`/org/operations/${encodeURIComponent(`booking:${slot.allocatedBookingId}`)}`}
                                      className="font-medium text-primary underline-offset-2 hover:underline"
                                    >
                                      Mở hồ sơ #{slot.allocatedBookingId.slice(0, 8).toUpperCase()}
                                    </Link>
                                  </>
                                ) : null}
                              </div>
                            </div>
                            <Badge variant={slot.status === "BOOKED" ? "default" : slot.status === "AVAILABLE" ? "success" : "secondary"}>
                              {SLOT_STATUS_LABELS[slot.status] ?? slot.status}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <p className="text-xs text-muted-foreground">Chọn một ô ngày trên bảng lịch để xem chi tiết ca và booking.</p>
                )}
              </TabsContent>

              <TabsContent value="weekly">
                <TechnicianWeeklyScheduleEditor
                  key={`${inspectorTech.technicianId}-${weeklyOverview?.currentRule?.id ?? "none"}-${weeklyOverview?.currentRule?.version ?? 0}`}
                  organizationId={organizationId}
                  technicianId={inspectorTech.technicianId}
                  overview={weeklyOverview}
                  onSaved={async () => {
                    await Promise.all([loadTechnicianBundle(inspectorTech.technicianId), fetchCalendar()]);
                  }}
                />
              </TabsContent>

              <TabsContent value="exceptions">
                <TechnicianScheduleExceptionsTab
                  organizationId={organizationId}
                  technicianId={inspectorTech.technicianId}
                  exceptions={scheduleExceptions}
                  onChanged={async () => {
                    await Promise.all([loadTechnicianBundle(inspectorTech.technicianId), fetchCalendar()]);
                  }}
                />
              </TabsContent>

              <TabsContent value="windows" className="space-y-4">
                {canManage ? (
                  <form onSubmit={handleAddManualWindow} className="space-y-3">
                    <FormSection
                      title="Thêm khung giờ thủ công (1 ngày)"
                      description="Khung giờ bổ sung thủ công được bảo toàn khi đồng bộ lịch tuần."
                    >
                      <div className="grid gap-3 sm:grid-cols-3">
                        <FormField label="Ngày" htmlFor="sched-date" required>
                          <Input id="sched-date" type="date" value={scheduleDate} onChange={(e) => setScheduleDate(e.target.value)} required />
                        </FormField>
                        <FormField label="Bắt đầu" htmlFor="sched-start" required>
                          <Input id="sched-start" type="time" step="60" lang="en-GB" value={startTime} onChange={(e) => setStartTime(e.target.value)} required />
                        </FormField>
                        <FormField label="Kết thúc" htmlFor="sched-end" required>
                          <Input id="sched-end" type="time" step="60" lang="en-GB" value={endTime} onChange={(e) => setEndTime(e.target.value)} required />
                        </FormField>
                      </div>
                      <div className="flex justify-end">
                        <Button type="submit" size="sm" disabled={savingWindow}>
                          <Plus className="h-3.5 w-3.5" />
                          Thêm khung giờ
                        </Button>
                      </div>
                    </FormSection>
                  </form>
                ) : null}

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-muted-foreground">Khung giờ thực tế ({schedules.length})</h3>
                  {loadingDetail ? (
                    <Skeleton className="h-20 w-full" />
                  ) : (
                    schedules.map((w) => {
                      const isBooked = w.status === "BOOKED" || Boolean(w.allocatedBookingId);
                      return (
                        <div key={w.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
                          <div>
                            <p className="font-medium text-foreground">
                              {formatDateTime(w.startsAt)} → {formatDateTime(w.endsAt)}
                            </p>
                            <p className="text-muted-foreground">
                              {w.source ? (SLOT_SOURCE_LABELS[w.source] ?? w.source) : "Không xác định"} · {SLOT_STATUS_LABELS[w.status] ?? w.status}
                            </p>
                          </div>
                          {canManage && !isBooked ? (
                            <Button type="button" size="sm" variant="ghost" onClick={() => void handleDeleteManualWindow(w)}>
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          ) : null}
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="space-y-2 border-t border-border pt-3">
                  <h3 className="text-xs font-semibold text-muted-foreground">Lịch sử thay đổi ({audits.length})</h3>
                  {audits.map((a) => (
                    <div key={a.id} className="rounded-lg border border-border p-3 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                          <History className="h-3.5 w-3.5 text-muted-foreground" />
                          {SCHEDULE_AUDIT_LABELS[a.action] ?? a.action}
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">{formatDateTime(a.createdAt)}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </TabsContent>
            </Tabs>
          </div>
        ) : null}
      </ContextInspector>

      <TechnicianFormDrawer
        organizationId={organizationId}
        open={formDrawerOpen}
        editTarget={editTarget}
        onClose={() => setFormDrawerOpen(false)}
        onSaved={(saved) => {
          setRoster((prev) =>
            prev.some((t) => t.id === saved.id)
              ? prev.map((t) => (t.id === saved.id ? saved : t))
              : [saved, ...prev]
          );
          if (inspectorTech?.technicianId === saved.id) {
            setManualInspectorTech((prev) =>
              prev ? { ...prev, fullName: saved.fullName, specialties: saved.specialties, status: saved.status } : prev
            );
          }
          void fetchCalendar();
        }}
      />

      {roster.some((t) => t.status === "INACTIVE") ? (
        <section className="space-y-3 border-t border-border pt-5">
          <div>
            <h2 className="font-semibold">
              Kỹ thuật viên đang tạm ngưng ({roster.filter((t) => t.status === "INACTIVE").length})
            </h2>
            <p className="text-xs text-muted-foreground">
              Các kỹ thuật viên ở trạng thái Tạm ngưng không nhận phân công trên lịch trực.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {roster
              .filter((t) => t.status === "INACTIVE")
              .map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card p-3.5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">
                        {t.fullName}
                      </span>
                      <StatusBadge status={t.status} />
                    </div>
                    <p className="truncate text-xs text-muted-foreground">
                      {t.specialties.map((s) => getServiceCategoryLabel(s, categoryLookup)).join(", ") || "Đa năng"}
                    </p>
                  </div>
                  {canManage ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditTarget(t);
                        setFormDrawerOpen(true);
                      }}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Sửa
                    </Button>
                  ) : null}
                </div>
              ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-3 border-t border-border pt-5">
        <h2 className="font-semibold">Yêu cầu thay đổi lịch</h2>
        <p className="text-sm text-muted-foreground">{pendingRequestCount} yêu cầu đang chờ xử lý</p>
        <OrgScheduleRequestsPanel
          organizationId={organizationId}
          canManage={canManage}
          onReviewed={async () => {
            await fetchCalendar();
            if (inspectorTech) {
              await loadTechnicianBundle(inspectorTech.technicianId);
            }
          }}
        />
      </section>
    </div>
  );
}

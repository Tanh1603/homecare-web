import type { OrgBookingItem } from "../api/org-ops.adapter";
import type {
  BookingDetailDto,
  CalendarDayItem,
  TechnicianCalendarRow,
} from "../api/org-ops.http";
import { SAME_ORG_REASSIGN_STATUSES } from "../components/org-booking-assign-dialog";

export const DISPATCH_TIMEZONE = "Asia/Ho_Chi_Minh";

export const TIMELINE_START_MIN = 6 * 60; // 06:00
export const TIMELINE_END_MIN = 22 * 60; // 22:00
export const TIMELINE_TOTAL_MIN = TIMELINE_END_MIN - TIMELINE_START_MIN;
export const TIMELINE_TICKS = [6, 8, 10, 12, 14, 16, 18, 20, 22] as const;

export interface TimelineWindow {
  startMin: number;
  endMin: number;
  totalMin: number;
  ticks: number[];
}

export const DEFAULT_TIMELINE_WINDOW: TimelineWindow = {
  startMin: TIMELINE_START_MIN,
  endMin: TIMELINE_END_MIN,
  totalMin: TIMELINE_TOTAL_MIN,
  ticks: [...TIMELINE_TICKS],
};

export type DispatchVisualState = "ASSIGNED" | "IN_PROGRESS" | "ATTENTION";

export type DispatchViewMode = "day" | "week";

export type DispatchQueueCategory =
  | "UNASSIGNED"
  | "FAILED"
  | "PENDING"
  | "REASSIGN_REQUIRED";

export interface DispatchQueueItem {
  booking: BookingDetailDto;
  category: DispatchQueueCategory;
  reasonLabel: string;
}

export interface DispatchAppointment {
  booking: BookingDetailDto;
  dateIso: string | null;
  hasOverlap: boolean;
  laneIndex: number;
}

export interface TechnicianDispatchRow {
  technician: TechnicianCalendarRow;
  daysByDate: ReadonlyMap<string, CalendarDayItem>;
  appointmentsByDate: ReadonlyMap<string, DispatchAppointment[]>;
  unscheduledAppointments: DispatchAppointment[];
}

const vnDateFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: DISPATCH_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const vnTimeFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: DISPATCH_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const vnShortDateFormatter = new Intl.DateTimeFormat("vi-VN", {
  timeZone: DISPATCH_TIMEZONE,
  weekday: "short",
  day: "2-digit",
  month: "2-digit",
});

const TERMINAL_STATUSES = new Set([
  "COMPLETED",
  "ACCEPTED",
  "CANCELLED",
  "CLOSED_UNRESOLVED",
  "CUSTOMER_NO_SHOW",
]);

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatUtcDateIso(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function todayVnIso(now = new Date()): string {
  return vnDateFormatter.format(now);
}

export function addDaysIso(iso: string, delta: number): string {
  const d = parseIsoDate(iso);
  d.setUTCDate(d.getUTCDate() + delta);
  return formatUtcDateIso(d);
}

export function startOfWeekMondayIso(iso: string): string {
  const d = parseIsoDate(iso);
  const diff = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  return formatUtcDateIso(d);
}

export function computeDispatchRange(
  anchorIso: string,
  mode: DispatchViewMode
): { from: string; to: string; dates: string[] } {
  const from = mode === "week" ? startOfWeekMondayIso(anchorIso) : anchorIso;
  const count = mode === "week" ? 7 : 1;
  const dates = Array.from({ length: count }, (_, idx) => addDaysIso(from, idx));
  return { from, to: dates[dates.length - 1], dates };
}

export function shiftDispatchAnchor(
  anchorIso: string,
  mode: DispatchViewMode,
  direction: -1 | 1
): string {
  return addDaysIso(anchorIso, direction * (mode === "week" ? 7 : 1));
}

export function toVnIsoDate(timestamp?: string | null): string | null {
  if (!timestamp) return null;
  const ms = Date.parse(timestamp);
  if (!Number.isFinite(ms)) return null;
  return vnDateFormatter.format(new Date(ms));
}

export function formatVnTime(timestamp?: string | null): string | null {
  if (!timestamp) return null;
  const ms = Date.parse(timestamp);
  if (!Number.isFinite(ms)) return null;
  return vnTimeFormatter.format(new Date(ms));
}

export function formatVnDayHeader(iso: string): string {
  const d = parseIsoDate(iso);
  return vnShortDateFormatter.format(new Date(d.getTime() + 12 * 3600 * 1000));
}

export function formatAppointmentWindow(booking: BookingDetailDto): string {
  const start = formatVnTime(booking.preferredStart);
  if (!start) return "Chưa có giờ hẹn";
  const end = formatVnTime(booking.preferredEnd);
  return end ? `${start} – ${end}` : start;
}

const vnHourMinFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: DISPATCH_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

export function getVnMinutesOfDay(timestamp?: string | null): number | null {
  if (!timestamp) return null;
  const ms = Date.parse(timestamp);
  if (!Number.isFinite(ms)) return null;
  const parts = vnHourMinFormatter.format(new Date(ms)).split(":");
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return (h % 24) * 60 + m;
}

function parseHhMmMinutes(hhmm?: string | null): number | null {
  if (!hhmm) return null;
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function resolveAppointmentRangeMinutes(
  startIso?: string | null,
  endIso?: string | null,
  referenceDateIso?: string | null
): [number, number] | null {
  const startMin = getVnMinutesOfDay(startIso);
  if (startMin === null) return null;
  const startDateIso = referenceDateIso ?? toVnIsoDate(startIso);
  const endDateIso = toVnIsoDate(endIso);
  const endMinRaw = getVnMinutesOfDay(endIso);

  let effectiveEnd: number;
  if (endDateIso && startDateIso && endDateIso > startDateIso) {
    effectiveEnd = 24 * 60;
  } else if (endMinRaw !== null && endMinRaw > startMin) {
    effectiveEnd = endMinRaw;
  } else {
    effectiveEnd = Math.min(24 * 60, startMin + 60);
  }
  return [startMin, effectiveEnd];
}

export function computeTimelineWindow(
  rows: readonly TechnicianDispatchRow[],
  dateIso: string
): TimelineWindow {
  let minStart = TIMELINE_START_MIN;
  let maxEnd = TIMELINE_END_MIN;

  for (const row of rows) {
    const day = row.daysByDate.get(dateIso);
    for (const slot of day?.slots ?? []) {
      if (slot.status !== "AVAILABLE" && slot.status !== "BOOKED") continue;
      const s = parseHhMmMinutes(slot.localStartTime) ?? getVnMinutesOfDay(slot.startsAt);
      const e = parseHhMmMinutes(slot.localEndTime) ?? getVnMinutesOfDay(slot.endsAt);
      if (s !== null && e !== null && e > s) {
        minStart = Math.min(minStart, s);
        maxEnd = Math.max(maxEnd, e);
      }
    }
    for (const { booking } of row.appointmentsByDate.get(dateIso) ?? []) {
      const range = resolveAppointmentRangeMinutes(
        booking.preferredStart,
        booking.preferredEnd,
        dateIso
      );
      if (range) {
        minStart = Math.min(minStart, range[0]);
        maxEnd = Math.max(maxEnd, range[1]);
      }
    }
  }

  const startHour = Math.max(0, Math.floor(minStart / 60));
  const endHour = Math.min(24, Math.ceil(maxEnd / 60));
  const startMin = startHour * 60;
  const endMin = Math.max(startMin + 60, endHour * 60);
  const firstTick = startHour % 2 === 0 ? startHour : startHour + 1;
  const ticks: number[] = [];
  for (let h = firstTick; h <= endHour; h += 2) {
    ticks.push(h);
  }
  return {
    startMin,
    endMin,
    totalMin: endMin - startMin,
    ticks,
  };
}

export function computeTimelineBlockPercent(
  startIso?: string | null,
  endIso?: string | null,
  window: TimelineWindow = DEFAULT_TIMELINE_WINDOW,
  referenceDateIso?: string | null
): { leftPct: number; widthPct: number } | null {
  const range = resolveAppointmentRangeMinutes(startIso, endIso, referenceDateIso);
  if (!range) return null;
  const [startMin, resolvedEnd] = range;
  const clampedStart = Math.max(
    window.startMin,
    Math.min(window.endMin - 30, startMin)
  );
  const effectiveEnd = Math.min(
    window.endMin,
    Math.max(clampedStart + 30, resolvedEnd)
  );

  const leftPct = ((clampedStart - window.startMin) / window.totalMin) * 100;
  const widthPct = Math.max(
    6,
    ((effectiveEnd - clampedStart) / window.totalMin) * 100
  );
  const safeLeft = Math.min(94, Math.max(0, leftPct));
  return {
    leftPct: safeLeft,
    widthPct: Math.min(100 - safeLeft, widthPct),
  };
}

export function computeOffShiftSegments(
  day?: CalendarDayItem,
  window: TimelineWindow = DEFAULT_TIMELINE_WINDOW
): Array<{ leftPct: number; widthPct: number }> {
  if (!day || day.dayStatus === "OFF" || day.dayStatus === "UNSCHEDULED") {
    return [{ leftPct: 0, widthPct: 100 }];
  }
  const workingIntervals = day.slots
    .filter((s) => s.status === "AVAILABLE" || s.status === "BOOKED")
    .map((s) => {
      const start =
        parseHhMmMinutes(s.localStartTime) ?? getVnMinutesOfDay(s.startsAt);
      const end =
        parseHhMmMinutes(s.localEndTime) ?? getVnMinutesOfDay(s.endsAt);
      return start !== null && end !== null && end > start
        ? [
            Math.max(window.startMin, start),
            Math.min(window.endMin, end),
          ]
        : null;
    })
    .filter((x): x is [number, number] => x !== null && x[1] > x[0])
    .sort((a, b) => a[0] - b[0]);

  if (workingIntervals.length === 0) {
    return [{ leftPct: 0, widthPct: 100 }];
  }

  const merged: Array<[number, number]> = [];
  for (const [s, e] of workingIntervals) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) {
      last[1] = Math.max(last[1], e);
    } else {
      merged.push([s, e]);
    }
  }

  const off: Array<{ leftPct: number; widthPct: number }> = [];
  let cursor = window.startMin;
  for (const [ws, we] of merged) {
    if (ws > cursor) {
      off.push({
        leftPct: ((cursor - window.startMin) / window.totalMin) * 100,
        widthPct: ((ws - cursor) / window.totalMin) * 100,
      });
    }
    cursor = Math.max(cursor, we);
  }
  if (cursor < window.endMin) {
    off.push({
      leftPct: ((cursor - window.startMin) / window.totalMin) * 100,
      widthPct: ((window.endMin - cursor) / window.totalMin) * 100,
    });
  }
  return off;
}

export function classifyDispatchVisualState(
  booking: BookingDetailDto,
  hasOverlap: boolean
): DispatchVisualState {
  if (
    hasOverlap ||
    booking.pendingRescheduleBy ||
    booking.status === "WAITING_FOR_PARTS" ||
    booking.status === "REVISION_REQUESTED" ||
    booking.status === "DISPUTED" ||
    booking.assignmentStatus === "REASSIGNING" ||
    booking.assignmentStatus === "UNFULFILLABLE"
  ) {
    return "ATTENTION";
  }
  if (
    booking.status === "IN_PROGRESS" ||
    booking.status === "COMPLETED_PENDING_ACCEPTANCE"
  ) {
    return "IN_PROGRESS";
  }
  return "ASSIGNED";
}

export function classifyDispatchQueue(
  bookings: readonly BookingDetailDto[]
): DispatchQueueItem[] {
  const items: DispatchQueueItem[] = [];
  for (const booking of bookings) {
    if (TERMINAL_STATUSES.has(booking.status)) continue;

    if (
      booking.assignmentStatus === "UNFULFILLABLE" ||
      booking.freeRescheduleAvailable
    ) {
      items.push({
        booking,
        category: "FAILED",
        reasonLabel: "Chưa có KTV thay thế · chờ khách đổi lịch",
      });
      continue;
    }

    if (booking.assignmentStatus === "REASSIGNING") {
      items.push({
        booking,
        category: "REASSIGN_REQUIRED",
        reasonLabel: "Đang điều phối KTV thay thế",
      });
      continue;
    }

    if (booking.allocationStatus === "FAILED") {
      items.push({
        booking,
        category: "FAILED",
        reasonLabel: "Phân công thất bại",
      });
      continue;
    }

    if (
      booking.status === "REQUESTED" &&
      !booking.assignedTechnicianId &&
      booking.allocationStatus === "PENDING"
    ) {
      items.push({
        booking,
        category: "PENDING",
        reasonLabel: "Đang chờ phân công",
      });
      continue;
    }

    if (
      (booking.status === "REQUESTED" && !booking.assignedTechnicianId) ||
      (booking.allocationStatus === "UNALLOCATED" && !booking.assignedTechnicianId)
    ) {
      items.push({
        booking,
        category: "UNASSIGNED",
        reasonLabel: "Chưa phân công",
      });
      continue;
    }

    if (
      SAME_ORG_REASSIGN_STATUSES.has(booking.status) &&
      !booking.assignedTechnicianId
    ) {
      items.push({
        booking,
        category: "REASSIGN_REQUIRED",
        reasonLabel: "Cần điều phối lại",
      });
    }
  }

  const priority: Record<DispatchQueueCategory, number> = {
    FAILED: 0,
    REASSIGN_REQUIRED: 1,
    UNASSIGNED: 2,
    PENDING: 3,
  };

  return items.sort((a, b) => {
    const pDiff = priority[a.category] - priority[b.category];
    if (pDiff !== 0) return pDiff;
    const aTime = a.booking.preferredStart ?? a.booking.createdAt ?? "";
    const bTime = b.booking.preferredStart ?? b.booking.createdAt ?? "";
    return aTime.localeCompare(bTime) || a.booking.id.localeCompare(b.booking.id);
  });
}

function appointmentsOverlap(a: BookingDetailDto, b: BookingDetailDto): boolean {
  const aStart = a.preferredStart ? Date.parse(a.preferredStart) : NaN;
  const bStart = b.preferredStart ? Date.parse(b.preferredStart) : NaN;
  if (!Number.isFinite(aStart) || !Number.isFinite(bStart)) return false;

  const aEndRaw = a.preferredEnd ? Date.parse(a.preferredEnd) : NaN;
  const bEndRaw = b.preferredEnd ? Date.parse(b.preferredEnd) : NaN;
  const aEnd = Number.isFinite(aEndRaw) && aEndRaw > aStart ? aEndRaw : aStart + 1;
  const bEnd = Number.isFinite(bEndRaw) && bEndRaw > bStart ? bEndRaw : bStart + 1;

  return aStart < bEnd && bStart < aEnd;
}

export function buildTechnicianDispatchRows(
  technicians: readonly TechnicianCalendarRow[],
  bookings: readonly BookingDetailDto[],
  dates: readonly string[]
): TechnicianDispatchRow[] {
  const dateSet = new Set(dates);

  return technicians.map((tech) => {
    const daysByDate = new Map<string, CalendarDayItem>();
    const allocatedFromCalendar = new Set<string>();
    for (const day of tech.days) {
      daysByDate.set(day.date, day);
      for (const slot of day.slots) {
        if (slot.allocatedBookingId) {
          allocatedFromCalendar.add(slot.allocatedBookingId);
        }
      }
    }

    const techBookings = bookings.filter(
      (b) =>
        !TERMINAL_STATUSES.has(b.status) &&
        (b.assignedTechnicianId === tech.technicianId ||
          allocatedFromCalendar.has(b.id))
    );

    const uniqueBookings = Array.from(
      new Map(techBookings.map((b) => [b.id, b])).values()
    ).sort((a, b) =>
      (a.preferredStart ?? a.createdAt ?? "").localeCompare(
        b.preferredStart ?? b.createdAt ?? ""
      )
    );

    const appointmentsByDate = new Map<string, DispatchAppointment[]>();
    const unscheduledAppointments: DispatchAppointment[] = [];

    for (const booking of uniqueBookings) {
      const dateIso = toVnIsoDate(booking.preferredStart);
      if (!dateIso) {
        unscheduledAppointments.push({ booking, dateIso: null, hasOverlap: false, laneIndex: 0 });
        continue;
      }
      if (!dateSet.has(dateIso)) continue;
      const list = appointmentsByDate.get(dateIso) ?? [];
      list.push({ booking, dateIso, hasOverlap: false, laneIndex: 0 });
      appointmentsByDate.set(dateIso, list);
    }

    for (const [dateIso, list] of appointmentsByDate.entries()) {
      const laneEnds: number[] = [];
      const marked = list.map((item, i) => {
        const startMs = item.booking.preferredStart ? Date.parse(item.booking.preferredStart) : 0;
        const endRaw = item.booking.preferredEnd ? Date.parse(item.booking.preferredEnd) : NaN;
        const endMs = Number.isFinite(endRaw) && endRaw > startMs ? endRaw : startMs + 3600_000;
        let laneIndex = laneEnds.findIndex((end) => end <= startMs);
        if (laneIndex === -1) {
          laneIndex = laneEnds.length;
          laneEnds.push(endMs);
        } else {
          laneEnds[laneIndex] = endMs;
        }
        return {
          ...item,
          laneIndex,
          hasOverlap: list.some(
            (other, j) => i !== j && appointmentsOverlap(item.booking, other.booking)
          ),
        };
      });
      appointmentsByDate.set(dateIso, marked);
    }

    return {
      technician: tech,
      daysByDate,
      appointmentsByDate,
      unscheduledAppointments,
    };
  });
}

export function toAssignTarget(booking: BookingDetailDto): OrgBookingItem {
  return {
    id: booking.id,
    customerName: booking.requesterName?.trim() || booking.requesterProfileId,
    serviceName: booking.serviceName,
    technicianId: booking.assignedTechnicianId ?? null,
    technicianName: booking.assignedTechnicianName ?? null,
    scheduledAt: booking.preferredStart ?? null,
    scheduledEnd: booking.preferredEnd ?? null,
    createdAt: booking.createdAt,
    address: booking.address,
    addressSnapshot: booking.addressSnapshot ?? null,
    totalAmount: booking.quotedPrice ?? 0,
    status: booking.status,
    allocationStatus: booking.allocationStatus,
    purpose: booking.purpose,
    issueMediaIds: booking.issueMediaIds,
    rescheduleCount: booking.rescheduleCount,
    pendingRescheduleStart: booking.pendingRescheduleStart,
    pendingRescheduleEnd: booking.pendingRescheduleEnd,
    pendingRescheduleBy: booking.pendingRescheduleBy,
    pendingRescheduleReason: booking.pendingRescheduleReason,
    version: booking.version,
  };
}

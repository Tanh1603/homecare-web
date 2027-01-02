export type BookingPresetSlot =
  | "NEXT_TWO_HOURS"
  | "TOMORROW_MORNING"
  | "TOMORROW_AFTERNOON";

export interface BookingTimeWindow {
  start: string;
  end: string;
}

export interface BookingDayOption {
  dayOffset: number;
  isoDate: string;
  label: string;
}

export interface BookingHourSlot {
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  label: string;
}

export const MAX_BOOKING_HORIZON_DAYS = 30;
const VN_TZ = "Asia/Ho_Chi_Minh";
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

export const BOOKING_PRESET_OPTIONS: Array<{
  id: BookingPresetSlot;
  label: string;
}> = [
  { id: "NEXT_TWO_HOURS", label: "Trong 2 giờ tới" },
  { id: "TOMORROW_MORNING", label: "Sáng mai · 08:00–12:00" },
  { id: "TOMORROW_AFTERNOON", label: "Chiều mai · 13:00–17:00" },
];

/** 30-minute start times from 07:00 to 21:00 (29 slots) for both FIXED and QUOTE_REQUIRED. */
export const BOOKING_HALF_HOUR_SLOTS: BookingHourSlot[] = (() => {
  const slots: BookingHourSlot[] = [];
  for (let total = 7 * 60; total <= 21 * 60; total += 30) {
    const startHour = Math.floor(total / 60);
    const startMinute = total % 60;
    const endTotal = total + 30;
    slots.push({
      startHour,
      startMinute,
      endHour: Math.floor(endTotal / 60),
      endMinute: endTotal % 60,
      label: `${String(startHour).padStart(2, "0")}:${String(startMinute).padStart(2, "0")}`,
    });
  }
  return slots;
})();

function getVnWallParts(nowMillis: number) {
  const vnDate = new Date(nowMillis + VN_OFFSET_MS);
  return {
    year: vnDate.getUTCFullYear(),
    month: vnDate.getUTCMonth(),
    day: vnDate.getUTCDate(),
    hour: vnDate.getUTCHours(),
    minute: vnDate.getUTCMinutes(),
  };
}

function formatUtcIsoDate(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseIsoDateParts(isoDate: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  return {
    year: Number.parseInt(match[1], 10),
    month: Number.parseInt(match[2], 10) - 1,
    day: Number.parseInt(match[3], 10),
  };
}

function vnWallToUtcMillis(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number
): number {
  return Date.UTC(year, month, day, hour, minute, 0, 0) - VN_OFFSET_MS;
}

function toIsoSeconds(millis: number): string {
  return new Date(millis).toISOString().replace(".000Z", "Z");
}

export function getBookingDateBounds(
  nowMillis: number,
  horizonDays = MAX_BOOKING_HORIZON_DAYS
): { minIsoDate: string; maxIsoDate: string } {
  const { year, month, day } = getVnWallParts(nowMillis);
  const minDt = new Date(Date.UTC(year, month, day));
  const maxDt = new Date(Date.UTC(year, month, day + Math.max(0, horizonDays - 1)));
  return {
    minIsoDate: formatUtcIsoDate(minDt),
    maxIsoDate: formatUtcIsoDate(maxDt),
  };
}

export function buildUpcomingBookingDays(
  nowMillis: number,
  count = 6
): BookingDayOption[] {
  const dowLabels = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
  const { year, month, day } = getVnWallParts(nowMillis);

  return Array.from({ length: count }, (_, offset) => {
    const dt = new Date(Date.UTC(year, month, day + offset));
    const dd = String(dt.getUTCDate()).padStart(2, "0");
    const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const dow = dowLabels[dt.getUTCDay()] ?? "";
    const label =
      offset === 0
        ? `Hôm nay (${dd}/${mm})`
        : offset === 1
          ? `Ngày mai (${dd}/${mm})`
          : `${dow} · ${dd}/${mm}`;
    return { dayOffset: offset, isoDate: formatUtcIsoDate(dt), label };
  });
}

export function availableHourSlotsForDate(
  nowMillis: number,
  isoDate: string
): BookingHourSlot[] {
  const { minIsoDate } = getBookingDateBounds(nowMillis);
  if (isoDate < minIsoDate) return [];
  if (isoDate > minIsoDate) return BOOKING_HALF_HOUR_SLOTS;

  const { hour, minute } = getVnWallParts(nowMillis);
  const currentMinutes = hour * 60 + minute;
  return BOOKING_HALF_HOUR_SLOTS.filter(
    (slot) => slot.startHour * 60 + slot.startMinute > currentMinutes
  );
}

export function computePresetBookingWindow(
  preset: BookingPresetSlot,
  nowMillis: number,
  isWindowRange: boolean,
  durationMinutes: number
): BookingTimeWindow {
  const safeDuration = Math.max(1, durationMinutes);
  let startMillis: number;
  if (preset === "NEXT_TWO_HOURS") {
    startMillis = nowMillis;
  } else {
    const { year, month, day } = getVnWallParts(nowMillis);
    const startHour = preset === "TOMORROW_MORNING" ? 8 : 13;
    startMillis = vnWallToUtcMillis(year, month, day + 1, startHour, 0);
  }

  const endMillis = isWindowRange
    ? startMillis + (preset === "NEXT_TWO_HOURS" ? 2 : 4) * 60 * 60 * 1000
    : startMillis + safeDuration * 60 * 1000;

  return {
    start: toIsoSeconds(startMillis),
    end: toIsoSeconds(endMillis),
  };
}

export function computeWindowForIsoDate(
  isoDate: string,
  slot: BookingHourSlot,
  isWindowRange: boolean,
  durationMinutes: number
): BookingTimeWindow | null {
  const parts = parseIsoDateParts(isoDate);
  if (!parts) return null;
  const startMillis = vnWallToUtcMillis(
    parts.year,
    parts.month,
    parts.day,
    slot.startHour,
    slot.startMinute
  );
  // QUOTE_REQUIRED uses a 2-hour survey window starting at the chosen 30-min slot;
  // FIXED uses exact service duration.
  const effectiveMinutes = isWindowRange ? 120 : Math.max(1, durationMinutes);
  const endMillis = startMillis + effectiveMinutes * 60 * 1000;

  return {
    start: toIsoSeconds(startMillis),
    end: toIsoSeconds(endMillis),
  };
}

export function formatVnWindowLabel(window: BookingTimeWindow): string {
  const fmtDate = new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TZ,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const fmtTime = new Intl.DateTimeFormat("vi-VN", {
    timeZone: VN_TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const s = new Date(window.start);
  const e = new Date(window.end);
  return `${fmtDate.format(s)} · ${fmtTime.format(s)} – ${fmtTime.format(e)}`;
}

export interface SuggestedAvailabilityWindow {
  startsAt: string;
  endsAt: string;
}

export interface DerivedAvailabilitySlots {
  slots: BookingHourSlot[];
  nextAvailableIsoDate: string | null;
}

/**
 * Convert backend GET /services/{id}/availability suggestedWindows into concrete 30-min
 * start slots for {@code isoDate} in Asia/Ho_Chi_Minh. If {@code isoDate} has no matching
 * windows, surfaces the nearest suggested future ISO date returned by backend lookahead.
 */
export function slotsFromSuggestedWindows(
  isoDate: string,
  suggestedWindows: readonly SuggestedAvailabilityWindow[],
  durationMinutes: number,
  isWindowRange = false
): DerivedAvailabilitySlots {
  const safeDuration = isWindowRange ? 120 : Math.max(1, durationMinutes);
  const seenMinutes = new Set<number>();
  const slots: BookingHourSlot[] = [];
  let nextAvailableIsoDate: string | null = null;

  for (const win of suggestedWindows) {
    const startMs = Date.parse(win.startsAt);
    const endMs = Date.parse(win.endsAt);
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
      continue;
    }
    const startParts = getVnWallParts(startMs);
    const winIsoDate = formatUtcIsoDate(
      new Date(Date.UTC(startParts.year, startParts.month, startParts.day))
    );
    if (winIsoDate !== isoDate) {
      if (
        winIsoDate > isoDate &&
        endMs - startMs >= safeDuration * 60_000 &&
        (!nextAvailableIsoDate || winIsoDate < nextAvailableIsoDate)
      ) {
        nextAvailableIsoDate = winIsoDate;
      }
      continue;
    }
    const endParts = getVnWallParts(endMs);
    const subMinuteRemainder = ((startMs % 60_000) + 60_000) % 60_000;
    const winStartMin =
      startParts.hour * 60 + startParts.minute + (subMinuteRemainder > 0 ? 1 : 0);
    const winEndMin =
      endParts.year === startParts.year &&
      endParts.month === startParts.month &&
      endParts.day === startParts.day
        ? endParts.hour * 60 + endParts.minute
        : 24 * 60;

    // Align first start upward to next 30-min mark unless that would drop the whole window.
    let cursor = Math.ceil(winStartMin / 30) * 30;
    if (cursor + safeDuration > winEndMin && winStartMin + safeDuration <= winEndMin) {
      cursor = winStartMin;
    }
    while (cursor + safeDuration <= winEndMin) {
      if (!seenMinutes.has(cursor)) {
        seenMinutes.add(cursor);
        const sh = Math.floor(cursor / 60);
        const sm = cursor % 60;
        const endCursor = cursor + 30;
        slots.push({
          startHour: sh,
          startMinute: sm,
          endHour: Math.floor(endCursor / 60),
          endMinute: endCursor % 60,
          label: `${String(sh).padStart(2, "0")}:${String(sm).padStart(2, "0")}`,
        });
      }
      cursor += 30;
    }
  }

  slots.sort(
    (a, b) => a.startHour * 60 + a.startMinute - (b.startHour * 60 + b.startMinute)
  );
  return { slots, nextAvailableIsoDate };
}

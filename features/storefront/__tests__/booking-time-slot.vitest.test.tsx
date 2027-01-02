import { describe, expect, it } from "vitest";
import {
  availableHourSlotsForDate,
  BOOKING_HALF_HOUR_SLOTS,
  buildUpcomingBookingDays,
  computePresetBookingWindow,
  computeWindowForIsoDate,
  getBookingDateBounds,
  MAX_BOOKING_HORIZON_DAYS,
  slotsFromSuggestedWindows,
} from "../lib/booking-time-slot";

describe("booking-time-slot (Mobile parity)", () => {
  // 2026-12-27 14:15:00 ICT (UTC+7) == 2026-12-27T07:15:00Z
  const nowMillis = Date.parse("2026-12-27T07:15:00Z");

  it("builds 6 upcoming days in Asia/Ho_Chi_Minh starting with Hôm nay and Ngày mai", () => {
    const days = buildUpcomingBookingDays(nowMillis, 6);
    expect(days).toHaveLength(6);
    expect(days[0]).toEqual({
      dayOffset: 0,
      isoDate: "2026-12-27",
      label: "Hôm nay (27/12)",
    });
    expect(days[1]).toEqual({
      dayOffset: 1,
      isoDate: "2026-12-28",
      label: "Ngày mai (28/12)",
    });
  });

  it("exposes 30-day horizon bounds matching provider schedule window", () => {
    expect(MAX_BOOKING_HORIZON_DAYS).toBe(30);
    expect(getBookingDateBounds(nowMillis)).toEqual({
      minIsoDate: "2026-12-27",
      maxIsoDate: "2027-01-25",
    });
  });

  it("provides 29 half-hour slots from 07:00 to 21:00 and filters past slots today", () => {
    expect(BOOKING_HALF_HOUR_SLOTS).toHaveLength(29);
    expect(BOOKING_HALF_HOUR_SLOTS[0]?.label).toBe("07:00");
    expect(BOOKING_HALF_HOUR_SLOTS[BOOKING_HALF_HOUR_SLOTS.length - 1]?.label).toBe("21:00");

    // At 14:15 ICT, next valid slot today is 14:30
    const todaySlots = availableHourSlotsForDate(nowMillis, "2026-12-27");
    expect(todaySlots[0]?.label).toBe("14:30");
    expect(todaySlots[todaySlots.length - 1]?.label).toBe("21:00");

    // Any future day within horizon gets all 29 slots
    const futureSlots = availableHourSlotsForDate(nowMillis, "2027-01-15");
    expect(futureSlots).toHaveLength(29);

    // Past date returns empty
    expect(availableHourSlotsForDate(nowMillis, "2026-12-26")).toEqual([]);
  });

  it("computes preset windows differently for FIXED appointment vs QUOTE_REQUIRED range", () => {
    const fixedTomorrow = computePresetBookingWindow(
      "TOMORROW_MORNING",
      nowMillis,
      false,
      90
    );
    // 2026-12-28 08:00 ICT = 01:00Z -> +90m = 02:30Z
    expect(fixedTomorrow).toEqual({
      start: "2026-12-28T01:00:00Z",
      end: "2026-12-28T02:30:00Z",
    });

    const quoteTomorrow = computePresetBookingWindow(
      "TOMORROW_MORNING",
      nowMillis,
      true,
      90
    );
    // 4-hour range 08:00–12:00 ICT = 01:00Z–05:00Z
    expect(quoteTomorrow).toEqual({
      start: "2026-12-28T01:00:00Z",
      end: "2026-12-28T05:00:00Z",
    });
  });

  it("computes custom slot window for any ISO date (2h for QUOTE_REQUIRED, duration for FIXED)", () => {
    const slot = {
      startHour: 15,
      startMinute: 30,
      endHour: 16,
      endMinute: 0,
      label: "15:30",
    };

    // 2027-01-15 15:30 ICT == 08:30Z -> +2h = 10:30Z
    const quoteWin = computeWindowForIsoDate("2027-01-15", slot, true, 60);
    expect(quoteWin).toEqual({
      start: "2027-01-15T08:30:00Z",
      end: "2027-01-15T10:30:00Z",
    });

    // FIXED with 90m duration: 08:30Z -> 10:00Z
    const fixedWin = computeWindowForIsoDate("2027-01-15", slot, false, 90);
    expect(fixedWin).toEqual({
      start: "2027-01-15T08:30:00Z",
      end: "2027-01-15T10:00:00Z",
    });
  });

  it("derives concrete bookable 30-min slots from backend suggestedWindows and surfaces next available day", () => {
    const derived = slotsFromSuggestedWindows(
      "2027-01-03",
      [
        { startsAt: "2027-01-03T08:30:00+07:00", endsAt: "2027-01-03T10:30:00+07:00" },
        { startsAt: "2027-01-03T14:00:00+07:00", endsAt: "2027-01-03T15:00:00+07:00" },
      ],
      60
    );
    expect(derived.nextAvailableIsoDate).toBeNull();
    expect(derived.slots.map((s) => s.label)).toEqual(["08:30", "09:00", "09:30", "14:00"]);

    // When selected date is fully booked and backend suggests next day
    const nextDay = slotsFromSuggestedWindows(
      "2027-01-03",
      [{ startsAt: "2027-01-04T08:30:00+07:00", endsAt: "2027-01-04T11:30:00+07:00" }],
      60
    );
    expect(nextDay.slots).toEqual([]);
    expect(nextDay.nextAvailableIsoDate).toBe("2027-01-04");
  });
});

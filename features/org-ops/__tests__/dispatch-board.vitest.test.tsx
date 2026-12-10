import { describe, expect, it } from "vitest";
import type {
  BookingDetailDto,
  TechnicianCalendarRow,
} from "../api/org-ops.http";
import {
  buildTechnicianDispatchRows,
  classifyDispatchQueue,
  computeDispatchRange,
  computeOffShiftSegments,
  computeTimelineBlockPercent,
  computeTimelineWindow,
  formatAppointmentWindow,
  shiftDispatchAnchor,
  toVnIsoDate,
} from "../lib/dispatch-board";

function makeBooking(
  id: string,
  overrides: Partial<BookingDetailDto> = {}
): BookingDetailDto {
  return {
    id,
    requesterProfileId: "cust-1",
    requesterName: "Nguyễn Văn A",
    serviceName: "AC_REPAIR_INSTALL",
    purpose: "REPAIR",
    address: "10 Hai Bà Trưng, Q.1, TP.HCM",
    status: "REQUESTED",
    allocationStatus: "UNALLOCATED",
    quotedPrice: 350000,
    preferredStart: "2026-12-10T02:00:00Z", // 09:00 GMT+7
    preferredEnd: "2026-12-10T04:00:00Z", // 11:00 GMT+7
    assignedTechnicianId: null,
    assignedTechnicianName: null,
    version: 1,
    ...overrides,
  };
}

function makeTech(
  technicianId: string,
  fullName: string,
  dates: string[] = ["2026-12-10"]
): TechnicianCalendarRow {
  return {
    technicianId,
    profileId: `prof-${technicianId}`,
    fullName,
    status: "ACTIVE",
    isOnline: true,
    specialties: ["AC_REPAIR_INSTALL"],
    timezone: "Asia/Ho_Chi_Minh",
    days: dates.map((date) => ({
      date,
      dayOfWeek: "THURSDAY",
      dayStatus: "WORKING",
      projected: false,
      bookingCount: 0,
      slots: [
        {
          startsAt: `${date}T01:00:00Z`,
          endsAt: `${date}T10:00:00Z`,
          localStartTime: "08:00",
          localEndTime: "17:00",
          status: "AVAILABLE",
          source: "RECURRING",
          projected: false,
        },
      ],
    })),
  };
}

describe("dispatch-board helpers", () => {
  it("converts UTC timestamps to Asia/Ho_Chi_Minh dates without off-by-one day drift", () => {
    expect(toVnIsoDate("2026-12-10T18:30:00Z")).toBe("2026-12-11");
    expect(toVnIsoDate("2026-12-10T16:59:59Z")).toBe("2026-12-10");
  });

  it("computes day and week ranges across month boundaries", () => {
    expect(computeDispatchRange("2026-12-31", "day")).toEqual({
      from: "2026-12-31",
      to: "2026-12-31",
      dates: ["2026-12-31"],
    });
    const week = computeDispatchRange("2026-12-31", "week");
    expect(week.from).toBe("2026-12-28");
    expect(week.to).toBe("2027-01-03");
    expect(week.dates).toHaveLength(7);
    expect(shiftDispatchAnchor("2026-12-31", "day", 1)).toBe("2027-01-01");
    expect(shiftDispatchAnchor("2026-12-31", "week", -1)).toBe("2026-12-24");
  });

  it("classifies unassigned, failed, pending, and reassignment bookings while excluding assigned and terminal jobs", () => {
    const queue = classifyDispatchQueue([
      makeBooking("b-unassigned", { status: "REQUESTED", allocationStatus: "UNALLOCATED" }),
      makeBooking("b-failed", { status: "REQUESTED", allocationStatus: "FAILED" }),
      makeBooking("b-unfulfillable", {
        status: "REQUESTED",
        allocationStatus: "UNALLOCATED",
        assignmentStatus: "UNFULFILLABLE",
        freeRescheduleAvailable: true,
      }),
      makeBooking("b-reassigning", {
        status: "ASSIGNED",
        allocationStatus: "ALLOCATED",
        assignmentStatus: "REASSIGNING",
        assignedTechnicianId: "tech-1",
      }),
      makeBooking("b-pending", { status: "REQUESTED", allocationStatus: "PENDING" }),
      makeBooking("b-reassign", { status: "IN_PROGRESS", allocationStatus: "RELEASED", assignedTechnicianId: null }),
      makeBooking("b-assigned", { status: "ASSIGNED", allocationStatus: "ALLOCATED", assignmentStatus: "COMMITTED", assignedTechnicianId: "tech-1" }),
      makeBooking("b-completed", { status: "COMPLETED", allocationStatus: "ALLOCATED", assignedTechnicianId: "tech-1" }),
    ]);

    expect(queue.map((q) => [q.booking.id, q.category])).toEqual([
      ["b-failed", "FAILED"],
      ["b-unfulfillable", "FAILED"],
      ["b-reassign", "REASSIGN_REQUIRED"],
      ["b-reassigning", "REASSIGN_REQUIRED"],
      ["b-unassigned", "UNASSIGNED"],
      ["b-pending", "PENDING"],
    ]);
  });

  it("places assigned jobs under the right technician, detects overlaps, and represents missing times honestly", () => {
    const tech = makeTech("tech-1", "Trần Kỹ Thuật");
    const bookings = [
      makeBooking("b-1", {
        status: "ASSIGNED",
        allocationStatus: "ALLOCATED",
        assignedTechnicianId: "tech-1",
        preferredStart: "2026-12-10T02:00:00Z",
        preferredEnd: "2026-12-10T04:00:00Z",
      }),
      makeBooking("b-2", {
        status: "IN_PROGRESS",
        allocationStatus: "ALLOCATED",
        assignedTechnicianId: "tech-1",
        preferredStart: "2026-12-10T03:00:00Z",
        preferredEnd: "2026-12-10T05:00:00Z",
      }),
      makeBooking("b-no-time", {
        status: "ASSIGNED",
        allocationStatus: "ALLOCATED",
        assignedTechnicianId: "tech-1",
        preferredStart: null,
        preferredEnd: null,
      }),
    ];

    const rows = buildTechnicianDispatchRows([tech], bookings, ["2026-12-10"]);
    expect(rows).toHaveLength(1);
    const dayAppts = rows[0].appointmentsByDate.get("2026-12-10") ?? [];
    expect(dayAppts.map((a) => [a.booking.id, a.hasOverlap])).toEqual([
      ["b-1", true],
      ["b-2", true],
    ]);
    expect(rows[0].unscheduledAppointments.map((a) => a.booking.id)).toEqual(["b-no-time"]);
    expect(formatAppointmentWindow(bookings[2])).toBe("Chưa có giờ hẹn");
  });

  it("expands timeline dynamically for evening/early shifts & bookings and packs 3+ overlaps into distinct lanes", () => {
    const tech = makeTech("tech-1", "Trần Ca Tối");
    tech.days[0].slots = [
      {
        startsAt: "2026-12-10T11:00:00Z", // 18:00 GMT+7
        endsAt: "2026-12-10T16:30:00Z",   // 23:30 GMT+7
        localStartTime: "18:00",
        localEndTime: "23:30",
        status: "AVAILABLE",
        source: "RECURRING",
        projected: false,
      },
    ];
    const bookings = [
      makeBooking("b-early", {
        status: "ASSIGNED",
        assignedTechnicianId: "tech-1",
        preferredStart: "2026-12-09T22:30:00Z", // 05:30 GMT+7 on 2026-12-10
        preferredEnd: "2026-12-09T23:30:00Z",   // 06:30 GMT+7
      }),
      makeBooking("b-ov-1", {
        status: "ASSIGNED",
        assignedTechnicianId: "tech-1",
        preferredStart: "2026-12-10T12:00:00Z", // 19:00
        preferredEnd: "2026-12-10T14:00:00Z",   // 21:00
      }),
      makeBooking("b-ov-2", {
        status: "ASSIGNED",
        assignedTechnicianId: "tech-1",
        preferredStart: "2026-12-10T12:30:00Z", // 19:30
        preferredEnd: "2026-12-10T14:30:00Z",   // 21:30
      }),
      makeBooking("b-ov-3", {
        status: "ASSIGNED",
        assignedTechnicianId: "tech-1",
        preferredStart: "2026-12-10T13:00:00Z", // 20:00
        preferredEnd: "2026-12-10T17:00:00Z",   // 00:00 next day
      }),
    ];

    const rows = buildTechnicianDispatchRows([tech], bookings, ["2026-12-10"]);
    const appts = rows[0].appointmentsByDate.get("2026-12-10") ?? [];
    expect(appts.map((a) => [a.booking.id, a.laneIndex])).toEqual([
      ["b-early", 0],
      ["b-ov-1", 0],
      ["b-ov-2", 1],
      ["b-ov-3", 2],
    ]);

    const win = computeTimelineWindow(rows, "2026-12-10");
    expect(win.startMin).toBe(5 * 60);
    expect(win.endMin).toBe(24 * 60);
    expect(win.ticks).toEqual([6, 8, 10, 12, 14, 16, 18, 20, 22, 24]);

    const midnightBlock = computeTimelineBlockPercent(
      "2026-12-10T13:00:00Z",
      "2026-12-10T17:00:00Z",
      win,
      "2026-12-10"
    );
    expect(midnightBlock).not.toBeNull();
    expect(midnightBlock!.leftPct).toBeCloseTo(((20 - 5) / 19) * 100, 1);
    expect(midnightBlock!.widthPct).toBeCloseTo(((24 - 20) / 19) * 100, 1);

    const offSegments = computeOffShiftSegments(tech.days[0], win);
    expect(offSegments).toHaveLength(2);
    expect(offSegments[0].widthPct).toBeCloseTo(((18 - 5) / 19) * 100, 1);
    expect(offSegments[1].widthPct).toBeCloseTo(((24 - 23.5) / 19) * 100, 1);
  });
});

import { describe, expect, it } from "vitest";
import type {
  BookingDetailDto,
  TechnicianCalendarRow,
} from "../api/org-ops.http";
import {
  buildTechnicianDispatchRows,
  classifyDispatchQueue,
  computeDispatchRange,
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
      makeBooking("b-pending", { status: "REQUESTED", allocationStatus: "PENDING" }),
      makeBooking("b-reassign", { status: "IN_PROGRESS", allocationStatus: "RELEASED", assignedTechnicianId: null }),
      makeBooking("b-assigned", { status: "ASSIGNED", allocationStatus: "ALLOCATED", assignedTechnicianId: "tech-1" }),
      makeBooking("b-completed", { status: "COMPLETED", allocationStatus: "ALLOCATED", assignedTechnicianId: "tech-1" }),
    ]);

    expect(queue.map((q) => [q.booking.id, q.category])).toEqual([
      ["b-failed", "FAILED"],
      ["b-reassign", "REASSIGN_REQUIRED"],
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
});

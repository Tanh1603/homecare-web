import { describe, expect, it } from "vitest";
import type { BookingDetailDto } from "../api/org-ops.http";
import {
  assignmentUnavailableLabel,
  bookingAssignmentAction,
} from "../components/org-booking-assign-dialog";
import { formatBookingServiceName } from "../lib/service-labels";

const booking: BookingDetailDto = {
  id: "booking",
  requesterProfileId: "customer",
  serviceName: "PLUMBING (DIAGNOSTIC)",
  address: "",
  status: "REQUESTED",
  allocationStatus: "UNALLOCATED",
  quotedPrice: 0,
  version: 0,
};

describe("organization booking assignment", () => {
  it("requires an unallocated request and a version for initial assignment", () => {
    expect(bookingAssignmentAction(booking)).toBe("assign");
    expect(bookingAssignmentAction({ ...booking, allocationStatus: "PENDING" })).toBeNull();
    expect(bookingAssignmentAction({ ...booking, version: undefined })).toBeNull();
  });

  it("allows reassignment for allocated bookings and active work", () => {
    const assigned = { ...booking, status: "ASSIGNED", allocationStatus: "ALLOCATED" };
    expect(bookingAssignmentAction(assigned)).toBeNull();
    expect(bookingAssignmentAction({ ...assigned, assignedTechnicianId: "technician" })).toBe("replace");
    expect(bookingAssignmentAction({ ...assigned, status: "WAITING_FOR_PARTS" })).toBe("reassign");
    expect(bookingAssignmentAction({ ...assigned, status: "COMPLETED" })).toBeNull();
  });

  it("presents synthesized service codes as Vietnamese labels", () => {
    expect(formatBookingServiceName(booking.serviceName)).toContain("ống nước");
    expect(formatBookingServiceName("UNKNOWN (DIAGNOSTIC)")).toBe("Khảo sát");
    expect(formatBookingServiceName("Vệ sinh máy lạnh")).toBe("Vệ sinh máy lạnh");
  });

  it("maps candidate unavailability reasons to clear Vietnamese labels", () => {
    expect(assignmentUnavailableLabel(null)).toBeNull();
    expect(assignmentUnavailableLabel("")).toBeNull();
    expect(assignmentUnavailableLabel("TECHNICIAN_SCHEDULE_CONFLICT")).toBe("Trùng lịch hẹn khác");
    expect(assignmentUnavailableLabel("SPECIALTY_MISMATCH")).toBe("Chưa đúng chuyên môn");
    expect(assignmentUnavailableLabel("TECHNICIAN_QUALIFICATION_REQUIRED")).toBe("Thiếu chứng chỉ KTV bắt buộc");
    expect(assignmentUnavailableLabel("NO_AVAILABLE_SCHEDULE")).toBe("Không có ca làm việc phù hợp");
  });
});

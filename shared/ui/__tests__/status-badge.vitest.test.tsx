import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { StatusBadge } from "../status-badge";
import { shouldAttachOrganizationHeader } from "@/shared/api/org-header-policy";

describe("StatusBadge Vietnamese localization", () => {
  const ALL_BACKEND_ENUMS = [
    // ServiceRequest
    "AWAITING_PROVIDER",
    "DIAGNOSTIC_BOOKED",
    "AWAITING_QUOTATION",
    "QUOTATION_SENT",
    "QUOTATION_REJECTED",
    "AWAITING_ALTERNATIVE",
    "AWAITING_WARRANTY_FALLBACK_CONSENT",
    "AWAITING_PAID_REPAIR_CONSENT",
    "BOOKED",
    "REJECTED",
    "CANCELLED",
    "EXPIRED",
    // AssignmentStatus
    "UNASSIGNED",
    "PLANNED",
    "OFFERED",
    "COMMITTED",
    "REASSIGNING",
    "UNFULFILLABLE",
    // AllocationStatus
    "UNALLOCATED",
    "ALLOCATING",
    "RECONCILIATION_PENDING",
    "ALLOCATED",
    "RELEASED",
    // Quotation & WorkUpdate & Warranty
    "SENT",
    "SUPERSEDED",
    "PENDING_VERIFICATION",
    "VERIFIED",
    "PENDING_APPROVAL",
    // BookingPurpose
    "DIAGNOSTIC",
    "REPAIR",
    "INSTALLATION",
    "REPLACEMENT",
    "WARRANTY_REWORK",
  ];

  it("localizes every backend enum without leaking UPPER_SNAKE_CASE", () => {
    for (const code of ALL_BACKEND_ENUMS) {
      const { unmount } = render(<StatusBadge status={code} />);
      const badge = screen.getByText(/.+/);
      expect(badge.textContent).not.toMatch(/^[A-Z0-9_]+$/);
      unmount();
    }
  });
});

describe("org-header-policy personal isolation", () => {
  it("never attaches X-Organization-Id on /ai routes", () => {
    expect(shouldAttachOrganizationHeader("GET", "/ai/conversations")).toBe(false);
    expect(shouldAttachOrganizationHeader("POST", "/ai/conversations/123/messages")).toBe(false);
  });
});

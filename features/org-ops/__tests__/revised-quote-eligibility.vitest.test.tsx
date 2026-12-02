import { describe, expect, it } from "vitest";
import {
  REVISED_QUOTE_BOOKING_STATUSES,
  canIssueRevisedQuotation,
} from "@/features/org-ops/components/org-quotation-drawer";

describe("Revised quotation booking eligibility parity (V2-05)", () => {
  it("allows ASSIGNED, IN_PROGRESS, and WAITING_FOR_PARTS non-diagnostic bookings", () => {
    expect(REVISED_QUOTE_BOOKING_STATUSES.has("WAITING_FOR_PARTS")).toBe(true);
    expect(canIssueRevisedQuotation({ status: "ASSIGNED", purpose: "REPAIR" })).toBe(true);
    expect(canIssueRevisedQuotation({ status: "IN_PROGRESS", purpose: "REPAIR" })).toBe(true);
    expect(canIssueRevisedQuotation({ status: "WAITING_FOR_PARTS", purpose: "REPAIR" })).toBe(true);
  });

  it("rejects DIAGNOSTIC bookings and non-eligible statuses", () => {
    expect(canIssueRevisedQuotation({ status: "IN_PROGRESS", purpose: "DIAGNOSTIC" })).toBe(false);
    expect(canIssueRevisedQuotation({ status: "REQUESTED", purpose: "REPAIR" })).toBe(false);
    expect(canIssueRevisedQuotation({ status: "COMPLETED", purpose: "REPAIR" })).toBe(false);
    expect(canIssueRevisedQuotation({ status: "CANCELLED", purpose: "REPAIR" })).toBe(false);
  });
});

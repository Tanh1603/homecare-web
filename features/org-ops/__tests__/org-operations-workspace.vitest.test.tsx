import { describe, expect, it } from "vitest";
import { resolveRequestPrimaryAction } from "@/features/org-ops/components/org-requests-panel";
import type { OrgServiceRequestItem } from "@/features/org-ops/api/org-ops.adapter";

function makeReq(overrides: Partial<OrgServiceRequestItem>): OrgServiceRequestItem {
  return {
    id: "req-1",
    requesterProfileId: "cust-1",
    requestType: "PAID_REPAIR",
    serviceCategory: "AC_CLEANING_MAINTENANCE",
    priceType: "QUOTE_REQUIRED",
    requiresOnsiteSurvey: false,
    inspectionFee: 0,
    preferredStart: "2026-12-03T02:00:00Z",
    address: "123 Lê Lợi",
    status: "AWAITING_PROVIDER",
    createdAt: "2026-12-02T10:00:00Z",
    ...overrides,
  };
}

describe("OrgOperationsWorkspace primary action progression", () => {
  it("distinguishes fixed-price acceptance and repair handoff without forcing quotation", () => {
    const fixedAwait = resolveRequestPrimaryAction(
      makeReq({ priceType: "FIXED", status: "AWAITING_PROVIDER", agreedFixedPrice: 300000 })
    );
    expect(fixedAwait.kind).toBe("ACCEPT");
    expect(fixedAwait.label).toContain("giá cố định");

    const fixedBooked = resolveRequestPrimaryAction(
      makeReq({ priceType: "FIXED", status: "BOOKED", repairBookingId: "bk-rep-1" })
    );
    expect(fixedBooked.kind).toBe("VIEW_REPAIR");
  });

  it("handles quote-required flow with and without onsite survey", () => {
    const surveyBooked = resolveRequestPrimaryAction(
      makeReq({
        priceType: "QUOTE_REQUIRED",
        requiresOnsiteSurvey: true,
        status: "DIAGNOSTIC_BOOKED",
        diagnosticBookingId: "bk-diag-1",
      })
    );
    expect(surveyBooked.kind).toBe("VIEW_SURVEY");

    const awaitingQuote = resolveRequestPrimaryAction(
      makeReq({
        priceType: "QUOTE_REQUIRED",
        requiresOnsiteSurvey: false,
        status: "AWAITING_QUOTATION",
      })
    );
    expect(awaitingQuote.kind).toBe("ISSUE_QUOTE");

    const quoteSent = resolveRequestPrimaryAction(
      makeReq({ priceType: "QUOTE_REQUIRED", status: "QUOTATION_SENT" })
    );
    expect(quoteSent.kind).toBe("NONE");
  });
});

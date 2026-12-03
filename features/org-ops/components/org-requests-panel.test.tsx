import { describe, expect, it } from "vitest";
import { calculateQuotationPreview, hasRecordedOnsiteSurvey } from "./org-quotation-drawer";

describe("OrgRequestsPanel onsite quotation preflight", () => {
  const diagnostic = {
    purpose: "DIAGNOSTIC",
    providerId: "organization-id",
    status: "IN_PROGRESS",
  };
  const arrival = {
    id: "arrival",
    bookingId: "diagnostic-id",
    technicianProfileId: "technician-id",
    kind: "ARRIVED",
    createdAt: "2026-12-01T01:00:00Z",
  };
  const diagnosis = {
    ...arrival,
    id: "diagnosis",
    kind: "DIAGNOSED",
    note: "Cần thay tụ khởi động",
    createdAt: "2026-12-01T01:30:00Z",
  };

  it("requires a noted diagnosis after arrival", () => {
    expect(hasRecordedOnsiteSurvey({
      ...diagnostic,
      workUpdates: [arrival, diagnosis],
    }, "organization-id")).toBe(true);
    expect(hasRecordedOnsiteSurvey({
      ...diagnostic,
      status: "COMPLETED",
      workUpdates: [arrival, diagnosis],
    }, "organization-id")).toBe(true);
    expect(hasRecordedOnsiteSurvey({
      ...diagnostic,
      workUpdates: [arrival, { ...diagnosis, note: " " }],
    }, "organization-id")).toBe(false);
    expect(hasRecordedOnsiteSurvey({
      ...diagnostic,
      workUpdates: [arrival, { ...diagnosis, createdAt: "2026-12-01T00:30:00Z" }],
    }, "organization-id")).toBe(false);
  });

  it("rejects an unrelated provider, repair visit or unstarted survey", () => {
    const booking = { ...diagnostic, workUpdates: [arrival, diagnosis] };
    expect(hasRecordedOnsiteSurvey(booking, "different-organization")).toBe(false);
    expect(hasRecordedOnsiteSurvey({ ...booking, purpose: "REPAIR" }, "organization-id")).toBe(false);
    expect(hasRecordedOnsiteSurvey({ ...booking, status: "REQUESTED" }, "organization-id")).toBe(false);
  });
});

describe("OrgRequestsPanel quotation arithmetic", () => {
  it("does not credit a configured fee with no confirmed payment", () => {
    const items = [{ type: "LABOR", description: "Thay tụ", quantity: 1, unitPrice: 250000 }] as const;
    expect(calculateQuotationPreview([...items], 0, true)).toEqual({
      itemsTotal: 250000, inspectionFeeCredit: 0, totalDueAfterCredit: 250000,
    });
    expect(calculateQuotationPreview([...items], 50000, false).totalDueAfterCredit).toBe(250000);
  });
  it("deducts 100% of paid inspection fee up to itemsTotal and never goes negative", () => {
    const preview = calculateQuotationPreview(
      [
        { type: "LABOR", description: "Thay đoạn ống", quantity: 1, unitPrice: 400000 },
        { type: "MATERIAL", description: "Ống PPR", quantity: 2, unitPrice: 50000 },
      ],
      150000,
      true
    );
    expect(preview.itemsTotal).toBe(500000);
    expect(preview.inspectionFeeCredit).toBe(150000);
    expect(preview.totalDueAfterCredit).toBe(350000);

    const capped = calculateQuotationPreview(
      [{ type: "LABOR", description: "Kiểm tra nhẹ", quantity: 1, unitPrice: 100000 }],
      150000,
      true
    );
    expect(capped.inspectionFeeCredit).toBe(100000);
    expect(capped.totalDueAfterCredit).toBe(0);
  });
});

import { describe, expect, it } from "vitest";
import type { OrgBookingItem, OrgServiceRequestItem } from "../api/org-ops.adapter";
import { buildOperationCases, collectOperationPages, paginateOperationCases } from "../lib/operation-cases";

const request = (id: string, extra: Partial<OrgServiceRequestItem> = {}): OrgServiceRequestItem => ({
  id, requesterProfileId: "customer", requestType: "PAID_REPAIR", serviceCategory: "AC_REPAIR_INSTALL",
  priceType: "QUOTE_REQUIRED", requiresOnsiteSurvey: true, inspectionFee: 0,
  preferredStart: "2026-12-03", address: "Address", status: "DIAGNOSTIC_BOOKED",
  createdAt: "2026-12-02T00:00:00Z", ...extra,
});
const booking = (id: string): OrgBookingItem => ({ id, customerName: "Customer", serviceName: "Service",
  technicianName: null, scheduledAt: null, totalAmount: 0, status: "REQUESTED", createdAt: "2026-12-01T00:00:00Z" });

describe("service case queue", () => {
  it("joins only explicit appointments and keeps typed identities distinct", () => {
    const cases = buildOperationCases([request("same", {diagnosticBookingId:"b1", repairBookingId:"b2"})],
      [booking("b1"), booking("b2"), booking("same")]);
    expect(cases.map(c => c.key)).toEqual(["request:same", "booking:same"]);
    expect(cases[0].bookings.map(b => b.id)).toEqual(["b1", "b2"]);
    expect(cases[1].request).toBeNull();
  });
  it("collects all pages before filtering and paginating", async () => {
    const all = await collectOperationPages(async page => ({
      items: Array.from({length:page === 3 ? 5 : 100}, (_,i) => request(String((page-1)*100+i))),
      pagination:{page,size:100,totalPages:3,totalItems:205},
    }));
    expect(all).toHaveLength(205);
    const result = paginateOperationCases(buildOperationCases(all,[]), {search:"204",page:1,size:20});
    expect(result.items.map(c => c.key)).toEqual(["request:204"]);
    expect(result.pagination.totalItems).toBe(1);
  });
  it("fails closed when a later page fails", async () => {
    await expect(collectOperationPages(async page => {
      if(page === 2) throw new Error("unavailable");
      return {items:[request("first")], pagination:{page,size:100,totalPages:2,totalItems:101}};
    })).rejects.toThrow("unavailable");
  });
});

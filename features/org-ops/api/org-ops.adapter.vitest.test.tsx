import { describe, expect, it, vi } from "vitest";
import { gatewayFetch } from "@/shared/api/gateway-client";
import { mapBooking, mapOrder, orgOpsApi } from "./org-ops.adapter";

vi.mock("@/shared/api/gateway-client", () => ({ gatewayFetch: vi.fn() }));

it("sends organization queue filters with the page request", async () => {
  vi.mocked(gatewayFetch).mockResolvedValue({
    items: [],
    pagination: { page: 2, size: 20, totalPages: 3, totalItems: 43 },
  });
  const result = await orgOpsApi.listBookingsPage("org-1", 2, 20, {
    status: "COMPLETED", purpose: "DIAGNOSTIC", historical: true,
  });
  expect(gatewayFetch).toHaveBeenCalledWith(
    "/bookings?page=2&size=20&status=COMPLETED&purpose=DIAGNOSTIC&historical=true",
    { organizationId: "org-1" },
  );
  expect(result.pagination.totalItems).toBe(43);
});

describe("org-ops address snapshot mapping", () => {
  it("maps booking addressSnapshot when present and keeps legacy fallback", () => {
    const withSnapshot = mapBooking({
      id: "b-1",
      requesterProfileId: "cust-1",
      requesterName: "Nguyen Van A",
      serviceName: "Sua dieu hoa",
      assignedTechnicianName: null,
      preferredStart: "2026-11-20T09:00:00Z",
      preferredEnd: "2026-11-20T10:00:00Z",
      createdAt: "2026-11-19T10:00:00Z",
      address: "10 Hai Ba Trung, Phường Tân Định, Thành phố Hồ Chí Minh",
      addressSnapshot: {
        addressId: "addr-1",
        recipientName: "Nguyen Van A",
        phoneNumber: "0901234567",
        wardCode: "26734",
        wardName: "Phường Tân Định",
        provinceCode: "79",
        provinceName: "Thành phố Hồ Chí Minh",
      },
      quotedPrice: 300000,
      status: "REQUESTED",
      allocationStatus: "UNALLOCATED",
      purpose: "DIAGNOSTIC",
    });

    expect(withSnapshot.addressSnapshot?.wardName).toBe("Phường Tân Định");
    expect(withSnapshot.addressSnapshot?.recipientName).toBe("Nguyen Van A");
    expect(withSnapshot.scheduledEnd).toBe("2026-11-20T10:00:00Z");
    expect(withSnapshot.purpose).toBe("DIAGNOSTIC");
    expect(withSnapshot.allocationStatus).toBe("UNALLOCATED");

    const legacy = mapBooking({
      id: "b-2",
      requesterProfileId: "cust-2",
      serviceName: "Bao duong",
      assignedTechnicianName: null,
      preferredStart: null,
      createdAt: "2026-11-19T10:00:00Z",
      address: "Legacy 123 Le Loi",
      quotedPrice: 200000,
      status: "REQUESTED",
    });

    expect(legacy.address).toBe("Legacy 123 Le Loi");
    expect(legacy.addressSnapshot).toBeNull();
    expect(legacy.scheduledAt).toBeNull();
    expect(legacy.customerName).toBe("Chưa có tên khách hàng");
  });

  it("maps order shippingAddressSnapshot when present", () => {
    const mapped = mapOrder({
      id: "ord-1",
      buyerProfileId: "buyer-1",
      buyerName: "Tran Thi B",
      shippingAddress: "45 Nguyen Hue, Phường Bến Nghé, Thành phố Hồ Chí Minh",
      shippingAddressSnapshot: {
        addressId: "addr-2",
        recipientName: "Tran Thi B",
        phoneNumber: "0909998888",
        wardName: "Phường Bến Nghé",
        provinceName: "Thành phố Hồ Chí Minh",
      },
      totalAmount: 200000,
      status: "PAID",
      paymentStatus: "PAID",
      lines: [],
    });

    expect(mapped.shippingAddressSnapshot?.provinceName).toBe("Thành phố Hồ Chí Minh");
    expect(mapped.shippingAddressSnapshot?.phoneNumber).toBe("0909998888");
  });
});

describe("orgOpsApi.getOperationCase authoritative lookup", () => {
  it("resolves a request: case beyond listing page 1 directly by ID without listing scan", async () => {
    vi.mocked(gatewayFetch).mockReset();
    vi.mocked(gatewayFetch).mockImplementation(async (path) => {
      if (path === "/service-requests/req-999") {
        return {
          id: "req-999",
          requesterProfileId: "cust-99",
          requesterName: "Khách Trang 3",
          requestType: "PAID_REPAIR",
          serviceCategory: "AC_REPAIR_INSTALL",
          priceType: "QUOTE_REQUIRED",
          requiresOnsiteSurvey: true,
          inspectionFee: 100000,
          preferredStart: "2026-12-10T02:00:00Z",
          address: "100 Nguyễn Huệ",
          status: "BOOKED",
          diagnosticBookingId: "bk-diag-9",
          repairBookingId: "bk-rep-9",
          createdAt: "2026-12-01T10:00:00Z",
        };
      }
      if (path === "/bookings/bk-diag-9") {
        return {
          id: "bk-diag-9",
          requesterProfileId: "cust-99",
          serviceName: "Khảo sát điều hòa",
          assignedTechnicianName: "Thợ A",
          preferredStart: "2026-12-08T02:00:00Z",
          createdAt: "2026-12-01T10:05:00Z",
          address: "100 Nguyễn Huệ",
          quotedPrice: 100000,
          status: "COMPLETED",
          purpose: "DIAGNOSTIC",
        };
      }
      if (path === "/bookings/bk-rep-9") {
        return {
          id: "bk-rep-9",
          requesterProfileId: "cust-99",
          serviceName: "Sửa điều hòa",
          assignedTechnicianName: "Thợ B",
          preferredStart: "2026-12-10T02:00:00Z",
          createdAt: "2026-12-02T10:00:00Z",
          address: "100 Nguyễn Huệ",
          quotedPrice: 450000,
          status: "ASSIGNED",
          purpose: "REPAIR",
        };
      }
      throw new Error(`Unexpected endpoint ${path}`);
    });

    const result = await orgOpsApi.getOperationCase("org-1", "request:req-999");
    expect(result.status).toBe("found");
    if (result.status === "found") {
      expect(result.serviceCase.key).toBe("request:req-999");
      expect(result.serviceCase.bookings.map((b) => b.id)).toEqual(["bk-diag-9", "bk-rep-9"]);
    }
    expect(gatewayFetch).not.toHaveBeenCalledWith(expect.stringContaining("/service-requests?"), expect.anything());
  });

  it("supports service request with no bookings and standalone booking: lookup", async () => {
    vi.mocked(gatewayFetch).mockReset();
    vi.mocked(gatewayFetch).mockImplementation(async (path) => {
      if (path === "/service-requests/req-no-bk") {
        return {
          id: "req-no-bk",
          requesterProfileId: "cust-1",
          requestType: "PAID_REPAIR",
          serviceCategory: "PLUMBING",
          priceType: "FIXED",
          requiresOnsiteSurvey: false,
          inspectionFee: 0,
          preferredStart: "2026-12-10T02:00:00Z",
          address: "10 Lê Lợi",
          status: "AWAITING_PROVIDER",
          createdAt: "2026-12-02T10:00:00Z",
        };
      }
      if (path === "/bookings/bk-direct") {
        return {
          id: "bk-direct",
          requesterProfileId: "cust-2",
          serviceName: "Lắp máy lọc nước",
          assignedTechnicianName: null,
          preferredStart: "2026-12-10T04:00:00Z",
          createdAt: "2026-12-02T11:00:00Z",
          address: "20 Hai Bà Trưng",
          quotedPrice: 150000,
          status: "REQUESTED",
          purpose: "INSTALLATION",
        };
      }
      if (path.startsWith("/service-requests?")) {
        return { items: [], pagination: { page: 1, size: 100, totalPages: 1, totalItems: 0 } };
      }
      throw new Error(`Unexpected endpoint ${path}`);
    });

    const reqOnly = await orgOpsApi.getOperationCase("org-1", "request:req-no-bk");
    expect(reqOnly.status).toBe("found");
    if (reqOnly.status === "found") {
      expect(reqOnly.serviceCase.bookings).toHaveLength(0);
    }

    const bkOnly = await orgOpsApi.getOperationCase("org-1", "booking:bk-direct");
    expect(bkOnly.status).toBe("found");
    if (bkOnly.status === "found") {
      expect(bkOnly.serviceCase.key).toBe("booking:bk-direct");
      expect(bkOnly.serviceCase.bookings[0]?.id).toBe("bk-direct");
    }
  });

  it("distinguishes 404 not_found, 403 forbidden, and temporary errors", async () => {
    const { GatewayApiError } = await import("@/shared/api/api-envelope");
    vi.mocked(gatewayFetch).mockReset();
    vi.mocked(gatewayFetch).mockRejectedValueOnce(
      new GatewayApiError({ message: "Not found", status: 404, errorCode: "NOT_FOUND" })
    );
    await expect(orgOpsApi.getOperationCase("org-1", "request:missing")).resolves.toEqual({ status: "not_found" });

    vi.mocked(gatewayFetch).mockRejectedValueOnce(
      new GatewayApiError({ message: "Forbidden", status: 403, errorCode: "FORBIDDEN" })
    );
    await expect(orgOpsApi.getOperationCase("org-1", "request:other-org")).resolves.toEqual({ status: "forbidden" });

    vi.mocked(gatewayFetch).mockRejectedValueOnce(
      new GatewayApiError({ message: "Upstream down", status: 503, errorCode: "UNAVAILABLE" })
    );
    await expect(orgOpsApi.getOperationCase("org-1", "request:temp-err")).rejects.toThrow("Upstream down");
  });
});

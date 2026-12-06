import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrgOperationCaseDetail } from "../components/org-operation-case-detail";
import type { OperationCase } from "../lib/operation-cases";

const { getBooking, listBookingPartsUsage, getBookingPayments } = vi.hoisted(() => ({
  getBooking: vi.fn(),
  listBookingPartsUsage: vi.fn(),
  getBookingPayments: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/shared/api/service-categories", () => ({
  useActiveServiceCategories: () => ({ data: [] }),
  buildCategoryLookup: () => new Map(),
}));

vi.mock("../api/org-ops.http", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api/org-ops.http")>();
  return {
    ...actual,
    orgOpsHttpApi: {
      ...actual.orgOpsHttpApi,
      getBooking,
      listBookingPartsUsage,
      getBookingPayments,
    },
  };
});

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false },
    },
  });
}

function buildCase(bookingId = "booking-1"): OperationCase {
  return {
    key: `booking:${bookingId}`,
    request: null,
    bookings: [
      {
        id: bookingId,
        customerName: "Nguyễn Thị Bình",
        serviceName: "Sửa máy lạnh Inverter",
        purpose: "REPAIR",
        status: "COMPLETED_PENDING_ACCEPTANCE",
        totalAmount: 450000,
        technicianName: "KTV Minh",
        scheduledAt: "2026-12-06T09:00:00Z",
        createdAt: "2026-12-06T08:00:00Z",
      },
    ],
    status: "COMPLETED_PENDING_ACCEPTANCE",
    createdAt: "2026-12-06T08:00:00Z",
  };
}

describe("OrgOperationCaseDetail work report and parts usage", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("renders completionSummary and actual parts usage with warranty metadata", async () => {
    getBooking.mockResolvedValue({
      id: "booking-1",
      requesterProfileId: "cust-1",
      requesterName: "Nguyễn Thị Bình",
      serviceName: "Sửa máy lạnh Inverter",
      purpose: "REPAIR",
      address: "123 Lê Lợi, Q1",
      status: "COMPLETED_PENDING_ACCEPTANCE",
      allocationStatus: "ALLOCATED",
      quotedPrice: 450000,
      version: 2,
      workUpdates: [
        {
          id: "wu-1",
          kind: "COMPLETED",
          note: "Đã thay tụ quạt dàn nóng và đo dòng ổn định",
          createdAt: "2026-12-06T10:00:00Z",
          evidence: [],
        },
      ],
      completionSummary: "Thay tụ 35uF chính hãng, chạy thử 15 phút đạt lạnh 9 độ C",
    });
    listBookingPartsUsage.mockResolvedValue([
      {
        id: "part-1",
        bookingId: "booking-1",
        partName: "Tụ quạt dàn nóng 35uF",
        partCode: "CAP-35UF",
        quantity: 1,
        partSource: "PROVIDER_INVENTORY",
        unitPrice: 180000,
        partsWarrantyStatus: "AVAILABLE",
        warrantyIssuer: "PROVIDER",
        createdAt: "2026-12-06T09:50:00Z",
      },
    ]);
    getBookingPayments.mockResolvedValue({
      bookingId: "booking-1",
      purpose: "REPAIR",
      currency: "VND",
      expected: 450000,
      collected: 0,
      refunded: 0,
      outstanding: 450000,
      canRecord: true,
      entries: [],
    });

    render(
      <QueryClientProvider client={createQueryClient()}>
        <OrgOperationCaseDetail
          organizationId="org-1"
          serviceCase={buildCase()}
          selectedBookingId="booking-1"
          onSelectBooking={vi.fn()}
        />
      </QueryClientProvider>
    );

    expect(
      await screen.findByText("Thay tụ 35uF chính hãng, chạy thử 15 phút đạt lạnh 9 độ C")
    ).toBeInTheDocument();
    expect(await screen.findByText("Tụ quạt dàn nóng 35uF")).toBeInTheDocument();
    expect(screen.getByText(/Mã: CAP-35UF/)).toBeInTheDocument();
    expect(screen.getByText(/SL 1/)).toBeInTheDocument();
    expect(screen.getByText(/Bảo hành linh kiện: AVAILABLE · PROVIDER/)).toBeInTheDocument();
  });

  it("shows error alert with retry button when parts usage fails and recovers on refetch", async () => {
    getBooking.mockResolvedValue({
      id: "booking-1",
      requesterProfileId: "cust-1",
      serviceName: "Sửa máy lạnh Inverter",
      address: "123 Lê Lợi, Q1",
      status: "ACCEPTED",
      allocationStatus: "ALLOCATED",
      quotedPrice: 300000,
      version: 3,
      workUpdates: [],
      completionSummary: "Vệ sinh xong",
    });
    listBookingPartsUsage
      .mockRejectedValueOnce(new Error("Upstream timeout"))
      .mockResolvedValueOnce([]);
    getBookingPayments.mockResolvedValue({
      bookingId: "booking-1",
      purpose: "REPAIR",
      currency: "VND",
      expected: 300000,
      collected: 300000,
      refunded: 0,
      outstanding: 0,
      canRecord: true,
      entries: [],
    });

    render(
      <QueryClientProvider client={createQueryClient()}>
        <OrgOperationCaseDetail
          organizationId="org-1"
          serviceCase={buildCase()}
          selectedBookingId="booking-1"
          onSelectBooking={vi.fn()}
        />
      </QueryClientProvider>
    );

    expect(await screen.findByText("Không tải được vật tư đã sử dụng.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() => {
      expect(
        screen.getByText("Chưa có vật tư thực tế được ghi nhận cho Booking này.")
      ).toBeInTheDocument();
    });
    expect(listBookingPartsUsage).toHaveBeenCalledTimes(2);
  });
});

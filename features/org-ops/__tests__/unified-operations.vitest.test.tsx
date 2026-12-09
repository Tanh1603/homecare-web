import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OrgOperationsWorkspace } from "../components/org-operations-workspace";
import { OrgOperationCaseDetailPage } from "../components/org-operation-case-detail-page";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/org/operations/request%3Ar1",
  useSearchParams: () => new URLSearchParams("page=2"),
}));

afterEach(() => {
  cleanup();
  replace.mockReset();
});

it("opens a linked survey on the dedicated case page without replacing the request", () => {
  const serviceCase = {
    key: "request:r1",
    request: {
      id: "r1",
      requesterProfileId: "customer",
      requesterName: "Khách yêu cầu",
      requestType: "PAID_REPAIR",
      serviceCategory: "AC_REPAIR_INSTALL",
      priceType: "QUOTE_REQUIRED",
      requiresOnsiteSurvey: true,
      diagnosticBookingId: "b1",
      repairBookingId: "b2",
      inspectionFee: 0,
      address: "Địa chỉ",
      preferredStart: "2026-12-03",
      status: "BOOKED",
      createdAt: "2026-12-01",
    },
    bookings: [],
    status: "BOOKED",
    createdAt: "2026-12-01",
  };
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrgOperationCaseDetailPage organizationId="org" serviceCase={serviceCase} />
    </QueryClientProvider>
  );
  fireEvent.click(screen.getByRole("button", { name: /Khảo sát · #b1/i }));
  expect(replace).toHaveBeenCalledWith(
    "/org/operations/request%3Ar1?page=2&appointment=b1",
    { scroll: false }
  );
  expect(screen.getByRole("heading", { name: /Sửa chữa & Lắp đặt máy lạnh/i })).toBeTruthy();
  expect(screen.getByText(/#r1/i)).toBeTruthy();
});

it("renders requests and standalone bookings in one table linking badges to dedicated case pages", () => {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <OrgOperationsWorkspace
        {...({
          organizationId: "org",
          items: [
            {
              key: "request:r1",
              request: {
                id: "r1",
                requesterName: "Khách yêu cầu",
                serviceCategory: "AC_REPAIR_INSTALL",
                priceType: "FIXED",
                status: "AWAITING_PROVIDER",
              },
              bookings: [],
              status: "AWAITING_PROVIDER",
              createdAt: "2026-12-01",
            },
            {
              key: "booking:b1",
              request: null,
              bookings: [
                {
                  id: "b1",
                  customerName: "Khách đặt lịch",
                  serviceName: "Sửa máy lạnh",
                  status: "REQUESTED",
                  totalAmount: 350000,
                },
              ],
              status: "REQUESTED",
              createdAt: "2026-12-01",
            },
          ],
          pagination: { page: 2, size: 20, totalPages: 3, totalItems: 42 },
        } as unknown as React.ComponentProps<typeof OrgOperationsWorkspace>)}
      />
    </QueryClientProvider>
  );
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.getByRole("table")).toBeTruthy();
  const bookingBadgeLink = screen.getByRole("link", { name: /Mở hồ sơ Khách đặt lịch/i });
  expect(bookingBadgeLink.getAttribute("href")).toBe(
    "/org/operations/booking%3Ab1?returnTo=%2Forg%2Foperations%3Fpage%3D2"
  );
  const requestBadgeLink = screen.getByRole("link", { name: /Mở hồ sơ Khách yêu cầu/i });
  expect(requestBadgeLink.getAttribute("href")).toBe(
    "/org/operations/request%3Ar1?returnTo=%2Forg%2Foperations%3Fpage%3D2"
  );
});

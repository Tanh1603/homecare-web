import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { OrgDispatchWorkspace } from "../components/org-dispatch-workspace";

const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: replaceMock, push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/org/dispatch",
  useSearchParams: () => new URLSearchParams("date=2026-12-10&mode=day"),
}));

vi.mock("@/shared/api/service-categories", () => ({
  useActiveServiceCategories: () => ({ data: [] }),
  buildCategoryLookup: () => new Map(),
}));

vi.mock("@/shared/hooks/use-mobile", () => ({
  useIsMobile: () => false,
}));

function renderWorkspace() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <OrgDispatchWorkspace organizationId="org-1" initialDate="2026-12-10" />
    </QueryClientProvider>
  );
}

describe("OrgDispatchWorkspace", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    replaceMock.mockReset();
  });

  it("renders unassigned queue, technician timeline, inspector, and assignment dialog", async () => {
    vi.spyOn(orgOpsHttpApi, "getOrganizationCalendar").mockResolvedValue({
      organizationId: "org-1",
      from: "2026-12-10",
      to: "2026-12-10",
      timezone: "Asia/Ho_Chi_Minh",
      horizonDays: 14,
      technicians: [
        {
          technicianId: "tech-1",
          profileId: "prof-1",
          fullName: "Lê Minh Thợ",
          status: "ACTIVE",
          isOnline: true,
          specialties: ["AC_REPAIR_INSTALL"],
          timezone: "Asia/Ho_Chi_Minh",
          days: [
            {
              date: "2026-12-10",
              dayOfWeek: "THURSDAY",
              dayStatus: "WORKING",
              projected: false,
              bookingCount: 1,
              slots: [
                {
                  startsAt: "2026-12-10T01:00:00Z",
                  endsAt: "2026-12-10T10:00:00Z",
                  localStartTime: "08:00",
                  localEndTime: "17:00",
                  status: "AVAILABLE",
                  source: "RECURRING",
                  projected: false,
                },
              ],
            },
          ],
        },
      ],
    });

    const unassignedBooking = {
      id: "11111111-1111-1111-1111-111111111111",
      requesterProfileId: "cust-1",
      requesterName: "Nguyễn Văn A",
      serviceName: "Vệ sinh máy lạnh",
      purpose: "REPAIR",
      address: "12 Lê Lợi, Q.1",
      status: "REQUESTED",
      allocationStatus: "UNALLOCATED",
      quotedPrice: 250000,
      preferredStart: "2026-12-10T02:00:00Z",
      preferredEnd: "2026-12-10T04:00:00Z",
      assignedTechnicianId: null,
      assignedTechnicianName: null,
      version: 1,
    };

    const assignedBooking = {
      id: "22222222-2222-2222-2222-222222222222",
      requesterProfileId: "cust-2",
      requesterName: "Trần Thị B",
      serviceName: "Sửa máy giặt",
      purpose: "REPAIR",
      address: "45 Pasteur, Q.3",
      status: "ASSIGNED",
      allocationStatus: "ALLOCATED",
      quotedPrice: 400000,
      preferredStart: "2026-12-10T06:00:00Z",
      preferredEnd: "2026-12-10T08:00:00Z",
      assignedTechnicianId: "tech-1",
      assignedTechnicianName: "Lê Minh Thợ",
      version: 2,
    };

    vi.spyOn(orgOpsHttpApi, "listAllOrganizationBookings").mockResolvedValue([
      unassignedBooking,
      assignedBooking,
    ]);
    vi.spyOn(orgOpsHttpApi, "getBooking").mockResolvedValue(unassignedBooking);
    vi.spyOn(orgOpsHttpApi, "listAssignmentCandidates").mockResolvedValue([
      {
        technicianId: "tech-1",
        fullName: "Lê Minh Thợ",
        specialties: ["AC_REPAIR_INSTALL"],
        unavailableReason: null,
      },
    ]);

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByText("Vệ sinh máy lạnh")).toBeInTheDocument();
      expect(screen.getAllByText("Lê Minh Thợ").length).toBeGreaterThanOrEqual(1);
      expect(screen.getByText("Sửa máy giặt")).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Phân công" }));

    await waitFor(() => {
      expect(orgOpsHttpApi.listAssignmentCandidates).toHaveBeenCalledWith(
        "org-1",
        "11111111-1111-1111-1111-111111111111"
      );
    });
  });

  it("shows explicit error alert instead of empty state when API fails", async () => {
    vi.spyOn(orgOpsHttpApi, "getOrganizationCalendar").mockRejectedValue(
      new Error("network")
    );
    vi.spyOn(orgOpsHttpApi, "listAllOrganizationBookings").mockResolvedValue([]);

    renderWorkspace();

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        /Không thể tải dữ liệu điều phối/i
      );
    });
  });
});

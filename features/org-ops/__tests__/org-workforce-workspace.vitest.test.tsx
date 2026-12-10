import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { orgOpsHttpApi } from "../api/org-ops.http";
import { OrgWorkforceWorkspace } from "../components/org-workforce-workspace";
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/org/workforce",
  useSearchParams: () => new URLSearchParams("techId=t1&from=2026-12-01&to=2026-12-07"),
}));
vi.mock("../api/org-ops.http", () => ({
  ScheduleConflictError: class ScheduleConflictError extends Error {},
  orgOpsHttpApi: {
    getOrganizationCalendar: vi.fn(async () => ({
      technicians: [],
      horizonDays: 30,
    })),
    listOrganizationScheduleRequests: vi.fn(async () => []),
    listTechnicianScheduleAudits: vi.fn(async () => []),
    listTechnicianSchedules: vi.fn(async () => []),
    getTechnicianWeeklySchedule: vi.fn(async () => null),
    listTechnicianScheduleExceptions: vi.fn(async () => []),
  },
}));
afterEach(cleanup);
it("keeps calendar and pending requests in one workspace without roster/calendar tabs", async () => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <OrgWorkforceWorkspace
        organizationId="org"
        canManage={false}
        rosterTechnicians={[]}
        initialSelectedTechnician={null}
      />
    </QueryClientProvider>,
  );
  expect(
    screen.queryByRole("tablist", {
      name: "Chế độ xem nhân sự và lịch làm việc",
    }),
  ).toBeNull();
  expect(
    await screen.findByRole("heading", { name: "Lịch làm việc kỹ thuật viên" }),
  ).toBeTruthy();
  expect(screen.getByText("Yêu cầu thay đổi lịch")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ngày" }));
  expect(replace).toHaveBeenCalledWith("/org/workforce?techId=t1&scale=day", { scroll: false });
  expect(
    screen.queryByRole("button", { name: "Thêm kỹ thuật viên" }),
  ).toBeNull();
});

it("merges consecutive slots into a single cell span and refreshes open inspector & dispatch caches", async () => {
  const calendarMock = vi.mocked(orgOpsHttpApi.getOrganizationCalendar);
  vi.mocked(orgOpsHttpApi.listTechnicianSchedules).mockResolvedValue([
    {
      id: "w-1",
      technicianId: "t1",
      startsAt: "2026-12-01T01:00:00Z",
      endsAt: "2026-12-01T15:00:00Z",
      status: "AVAILABLE",
    },
  ]);
  calendarMock
    .mockResolvedValueOnce({
      organizationId: "org",
      from: "2026-12-01",
      to: "2026-12-01",
      timezone: "Asia/Ho_Chi_Minh",
      horizonDays: 30,
      technicians: [
        {
          technicianId: "t1",
          profileId: "p1",
          fullName: "KTV Minh",
          status: "ACTIVE",
          isOnline: true,
          specialties: [],
          timezone: "Asia/Ho_Chi_Minh",
          days: [
            {
              date: "2026-12-01",
              dayOfWeek: "TUESDAY",
              dayStatus: "WORKING",
              projected: false,
              bookingCount: 0,
              slots: [
                {
                  windowId: "w-1",
                  startsAt: "2026-12-01T01:00:00Z",
                  endsAt: "2026-12-01T15:00:00Z",
                  localStartTime: "08:00",
                  localEndTime: "22:00",
                  status: "AVAILABLE",
                  source: "RECURRING",
                  projected: false,
                },
                {
                  windowId: "w-2",
                  startsAt: "2026-12-01T15:00:00Z",
                  endsAt: "2026-12-01T16:00:00Z",
                  localStartTime: "22:00",
                  localEndTime: "23:00",
                  status: "AVAILABLE",
                  source: "MANUAL",
                  projected: false,
                },
              ],
            },
          ],
        },
      ],
    })
    .mockResolvedValue({
      organizationId: "org",
      from: "2026-12-01",
      to: "2026-12-01",
      timezone: "Asia/Ho_Chi_Minh",
      horizonDays: 30,
      technicians: [
        {
          technicianId: "t1",
          profileId: "p1",
          fullName: "KTV Minh",
          status: "ACTIVE",
          isOnline: true,
          specialties: [],
          timezone: "Asia/Ho_Chi_Minh",
          days: [
            {
              date: "2026-12-01",
              dayOfWeek: "TUESDAY",
              dayStatus: "WORKING",
              projected: false,
              bookingCount: 0,
              slots: [
                {
                  windowId: "w-1",
                  startsAt: "2026-12-01T01:00:00Z",
                  endsAt: "2026-12-01T16:00:00Z",
                  localStartTime: "08:00",
                  localEndTime: "23:00",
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

  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidateSpy = vi.spyOn(client, "invalidateQueries");

  render(
    <QueryClientProvider client={client}>
      <OrgWorkforceWorkspace
        organizationId="org"
        canManage={true}
        rosterTechnicians={[]}
        initialSelectedTechnician={null}
      />
    </QueryClientProvider>,
  );

  expect(await screen.findAllByText("23:00")).not.toHaveLength(0);
  expect(screen.queryByText(/22:00 \(\+1\)/)).toBeNull();

  const cellButtons = screen.getAllByRole("button", { name: /08:00/i });
  fireEvent.click(cellButtons[0]);

  expect(await screen.findByText(/22:00 – 23:00/)).toBeInTheDocument();

  fireEvent.mouseDown(screen.getByRole("tab", { name: "Thủ công & Log" }), { button: 0 });
  expect(await screen.findByText("Không xác định · Còn trống")).toBeInTheDocument();
  fireEvent.mouseDown(screen.getByRole("tab", { name: "Ngày & Việc" }), { button: 0 });

  fireEvent.click(screen.getByRole("button", { name: /Làm mới/i }));

  await waitFor(() => {
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["org-calendar", "org"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["org-booking-assignment", "org"] });
    expect(screen.getByText(/08:00 – 23:00/)).toBeInTheDocument();
  });
});

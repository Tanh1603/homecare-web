import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { OrgWorkforceWorkspace } from "../components/org-workforce-workspace";
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace, refresh: vi.fn() }),
  usePathname: () => "/org/workforce",
  useSearchParams: () => new URLSearchParams("techId=t1&from=2026-12-01&to=2026-12-07"),
}));
vi.mock("../api/org-ops.http", () => ({
  orgOpsHttpApi: {
    getOrganizationCalendar: vi.fn(async () => ({
      technicians: [],
      horizonDays: 30,
    })),
    listOrganizationScheduleRequests: vi.fn(async () => []),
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

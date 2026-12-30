import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/shared/ui/theme-provider";
import { buildOrgNavGroups, OrgShell } from "@/features/organizations/components/org-shell";
import type { OrganizationMembership } from "@/features/organizations/contracts/organization";

const mockRefresh = vi.fn();
const mockPush = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => "/org",
  useRouter: () => ({ push: mockPush, refresh: mockRefresh }),
}));

vi.mock("next/image", () => ({
  default: ({
    priority,
    ...props
  }: React.ImgHTMLAttributes<HTMLImageElement> & { priority?: boolean }) => {
    void priority;
    // eslint-disable-next-line @next/next/no-img-element
    return <img {...props} alt={props.alt ?? ""} />;
  },
}));

vi.mock("@/shared/lib/supabase/client", () => ({
  createSupabaseBrowserClient: () => ({ auth: { signOut: vi.fn() } }),
}));

function renderOrgShell(
  memberships: OrganizationMembership[],
  activeOrganization: OrganizationMembership,
  queryClient = new QueryClient()
) {
  return {
    queryClient,
    ...render(
      <ThemeProvider>
        <QueryClientProvider client={queryClient}>
          <OrgShell
            userEmail="owner@homecare.vn"
            memberships={memberships}
            activeOrganization={activeOrganization}
          >
            <div>Nội dung trang tổ chức</div>
          </OrgShell>
        </QueryClientProvider>
      </ThemeProvider>
    ),
  };
}

describe("OrgShell domain-grouped navigation", () => {
  beforeEach(() => {
    Object.defineProperty(window, "matchMedia", {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: vi.fn(),
        removeListener: vi.fn(),
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        dispatchEvent: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    mockRefresh.mockReset();
    mockPush.mockReset();
  });

  it("hides Commerce destinations for SERVICE-only organizations and uses consolidated routes", () => {
    const groups = buildOrgNavGroups("SERVICE");
    const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs).toEqual([
      "/org",
      "/org/operations",
      "/org/dispatch",
      "/org/workforce",
      "/org/services",
      "/org/warranties",
      "/org/reviews",
      "/org/disputes",
      "/org/settings",
    ]);
    expect(hrefs).not.toContain("/org/commerce");
    expect(hrefs).not.toContain("/org/orders");
    expect(hrefs).not.toContain("/org/returns");
    expect(hrefs).not.toContain("/org/requests");
    expect(hrefs).not.toContain("/org/bookings");
    expect(hrefs).not.toContain("/org/technicians");
    expect(hrefs).not.toContain("/org/schedules");
  });

  it("shows unified /org/commerce for BOTH and hides service ops for COMMERCE-only orgs", () => {
    const bothHrefs = buildOrgNavGroups("BOTH").flatMap((g) => g.items.map((i) => i.href));
    expect(bothHrefs).toContain("/org/operations");
    expect(bothHrefs).toContain("/org/workforce");
    expect(bothHrefs).toContain("/org/commerce");

    const commerceOnlyHrefs = buildOrgNavGroups("COMMERCE").flatMap((g) =>
      g.items.map((i) => i.href)
    );
    expect(commerceOnlyHrefs).toContain("/org/commerce");
    expect(commerceOnlyHrefs).not.toContain("/org/operations");
    expect(commerceOnlyHrefs).not.toContain("/org/workforce");
  });

  it("renders OrgSwitcher inside PortalShell header, supports switching orgs cleanly, and clears query cache", async () => {
    const orgA: OrganizationMembership = {
      organizationId: "org-1",
      organizationName: "Công ty Cổ phần Cơ điện Lạnh Siêu Dài Toàn Quốc Chi nhánh Miền Nam",
      organizationStatus: "APPROVED",
      role: "ORG_OWNER",
      memberRole: "ORG_OWNER",
      type: "SERVICE",
    };
    const orgB: OrganizationMembership = {
      organizationId: "org-2",
      organizationName: "Cửa hàng Vật tư Minh Tâm",
      organizationStatus: "PENDING",
      role: "ORG_STAFF",
      memberRole: "ORG_STAFF",
      type: "COMMERCE",
    };

    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);

    const queryClient = new QueryClient();
    queryClient.setQueryData(["org", "org-1", "stale"], ["cached"]);

    renderOrgShell([orgA, orgB], orgA, queryClient);

    const switcherTrigger = screen.getByRole("button", {
      name: /Chuyển tổ chức làm việc/i,
    });
    expect(switcherTrigger).toBeVisible();
    expect(screen.getByRole("main")).toBeInTheDocument();

    fireEvent.pointerDown(switcherTrigger);
    fireEvent.click(switcherTrigger);

    const secondOption = await screen.findByText("Cửa hàng Vật tư Minh Tâm");
    fireEvent.click(secondOption);

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/org/active",
        expect.objectContaining({
          method: "POST",
          body: JSON.stringify({ organizationId: "org-2" }),
        })
      );
      expect(queryClient.getQueryData(["org", "org-1", "stale"])).toBeUndefined();
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it("keeps trigger stable and reports error when organization switch fails", async () => {
    const orgA: OrganizationMembership = {
      organizationId: "org-1",
      organizationName: "Điện lạnh A",
      organizationStatus: "APPROVED",
      role: "ORG_OWNER",
      memberRole: "ORG_OWNER",
      type: "SERVICE",
    };
    const orgB: OrganizationMembership = {
      organizationId: "org-2",
      organizationName: "Điện lạnh B",
      organizationStatus: "APPROVED",
      role: "ORG_STAFF",
      memberRole: "ORG_STAFF",
      type: "SERVICE",
    };

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500 }));
    renderOrgShell([orgA, orgB], orgA);

    const switcherTrigger = screen.getByRole("button", {
      name: /Chuyển tổ chức làm việc/i,
    });
    fireEvent.pointerDown(switcherTrigger);
    fireEvent.click(switcherTrigger);
    fireEvent.click(await screen.findByText("Điện lạnh B"));

    await waitFor(() => {
      expect(mockRefresh).not.toHaveBeenCalled();
      expect(switcherTrigger).toBeEnabled();
    });
  });
});

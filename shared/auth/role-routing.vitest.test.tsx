import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  canAccessCustomerPortal,
  hasOrgPortalRole,
  isAdminRole,
  isCustomerRole,
  isMobileOnlyRole,
  isTechnicianRole,
} from "@/shared/auth/roles";
import { resolveAuthRedirect } from "@/shared/auth/redirect";
import { requireCustomer, requireOrgContext, requireTechnician } from "@/shared/auth/guards";

const mocks = vi.hoisted(() => ({
  createSupabaseServerClient: vi.fn(),
  listMyMemberships: vi.fn(),
  redirect: vi.fn((path: string): never => {
    throw new Error(`NEXT_REDIRECT:${path}`);
  }),
}));

vi.mock("@/shared/lib/supabase/server", () => ({
  createSupabaseServerClient: mocks.createSupabaseServerClient,
}));
vi.mock("@/features/organizations/api/organizations.server", () => ({
  organizationsServerApi: { listMyMemberships: mocks.listMyMemberships },
}));
vi.mock("next/headers", () => ({ cookies: vi.fn(async () => ({ get: vi.fn() })) }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));

function mockAuthenticatedUser(roles: string[]) {
  mocks.createSupabaseServerClient.mockResolvedValue({
    auth: {
      getUser: vi.fn(async () => ({
        data: { user: { id: "u-1", email: "user@example.com", app_metadata: { roles } } },
        error: null,
      })),
      getSession: vi.fn(async () => ({
        data: { session: { access_token: "token" } },
      })),
    },
  });
}

describe("Web role routing & guards (Customer & Technician portals)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public-key");
  });

  it("supports CUSTOMER and TECHNICIAN directly on Web instead of marking them mobile-only", () => {
    expect(isMobileOnlyRole(["CUSTOMER"])).toBe(false);
    expect(isMobileOnlyRole(["TECHNICIAN"])).toBe(false);
    expect(isCustomerRole(["CUSTOMER"])).toBe(true);
    expect(isTechnicianRole(["TECHNICIAN"])).toBe(true);
    expect(hasOrgPortalRole(["ORGANIZATION"])).toBe(true);
    expect(isAdminRole(["ADMIN"])).toBe(true);
  });

  it("redirects Technician attempting /org to /technician instead of org onboarding", async () => {
    mockAuthenticatedUser(["TECHNICIAN"]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/technician");
    expect(mocks.listMyMemberships).not.toHaveBeenCalled();
  });

  it("guards /technician strictly to TECHNICIAN role", async () => {
    mockAuthenticatedUser(["CUSTOMER"]);
    await expect(requireTechnician("/technician")).rejects.toThrow(
      "NEXT_REDIRECT:/unauthorized?reason=technician_required"
    );

    mockAuthenticatedUser(["TECHNICIAN"]);
    const ctx = await requireTechnician("/technician");
    expect(ctx.roles).toContain("TECHNICIAN");
  });

  it("enforces Customer portal RBAC (allows CUSTOMER, empty roles, multi-role; rejects tech/admin/org-only)", async () => {
    expect(canAccessCustomerPortal(["CUSTOMER"])).toBe(true);
    expect(canAccessCustomerPortal([])).toBe(true);
    expect(canAccessCustomerPortal(["CUSTOMER", "ORGANIZATION"])).toBe(true);
    expect(canAccessCustomerPortal(["TECHNICIAN"])).toBe(false);
    expect(canAccessCustomerPortal(["ADMIN"])).toBe(false);
    expect(canAccessCustomerPortal(["ORGANIZATION"])).toBe(false);

    mockAuthenticatedUser(["TECHNICIAN"]);
    await expect(requireCustomer("/cart")).rejects.toThrow(
      "NEXT_REDIRECT:/unauthorized?reason=customer_required"
    );

    mockAuthenticatedUser(["ADMIN"]);
    await expect(requireCustomer("/cart")).rejects.toThrow(
      "NEXT_REDIRECT:/unauthorized?reason=customer_required"
    );

    mockAuthenticatedUser(["CUSTOMER", "ORGANIZATION"]);
    const multi = await requireCustomer("/cart");
    expect(multi.roles).toContain("CUSTOMER");

    mockAuthenticatedUser([]);
    const fresh = await requireCustomer("/cart");
    expect(fresh.roles).toEqual([]);
  });

  it("redirects global ADMIN with 0 org memberships to /admin", async () => {
    mockAuthenticatedUser(["ADMIN"]);
    mocks.listMyMemberships.mockResolvedValue([]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/admin");
  });

  it("preserves /register/org onboarding for fresh non-org accounts with 0 memberships", async () => {
    mockAuthenticatedUser(["CUSTOMER"]);
    mocks.listMyMemberships.mockResolvedValue([]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/register/org");
  });

  it("redirects org portal role with 0 memberships to /unauthorized", async () => {
    mockAuthenticatedUser(["ORGANIZATION"]);
    mocks.listMyMemberships.mockResolvedValue([]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/unauthorized");
  });

  it("preserves access to /org for multi-role accounts that have an actual organization membership", async () => {
    mockAuthenticatedUser(["CUSTOMER", "ORGANIZATION"]);
    mocks.listMyMemberships.mockResolvedValue([
      {
        organizationId: "org-1",
        organizationName: "Org One",
        organizationStatus: "APPROVED",
        memberRole: "OWNER",
        type: "SERVICE",
      },
    ]);
    const ctx = await requireOrgContext();
    expect(ctx.activeOrganization.organizationId).toBe("org-1");
  });

  it("resolves default landing paths by role and prevents cross-role next redirects", () => {
    expect(resolveAuthRedirect("/register/org", ["CUSTOMER"])).toBe("/register/org");
    expect(resolveAuthRedirect("/products/p-1", ["CUSTOMER"])).toBe("/products/p-1");
    expect(resolveAuthRedirect("https://evil.example/steal", ["CUSTOMER"])).toBe("/");
    expect(resolveAuthRedirect("//evil.example", ["TECHNICIAN"])).toBe("/technician");
    expect(resolveAuthRedirect("/org", ["TECHNICIAN"])).toBe("/technician");
    expect(resolveAuthRedirect("/org/bookings", ["TECHNICIAN"])).toBe("/technician");
    expect(resolveAuthRedirect("/account", ["TECHNICIAN"])).toBe("/technician");
    expect(resolveAuthRedirect(null, ["TECHNICIAN", "ORGANIZATION"])).toBe("/technician");
    expect(resolveAuthRedirect(null, ["ADMIN"])).toBe("/admin");
    expect(resolveAuthRedirect(null, ["ORGANIZATION"])).toBe("/org");
    expect(resolveAuthRedirect(null, ["TECHNICIAN"])).toBe("/technician");
    expect(resolveAuthRedirect(null, ["CUSTOMER"])).toBe("/");
  });
});

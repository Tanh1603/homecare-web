import { beforeEach, describe, expect, it, vi } from "vitest";
import { hasOrgPortalRole, isAdminRole, isMobileOnlyRole } from "@/shared/auth/roles";
import { resolveAuthRedirect } from "@/shared/auth/redirect";
import { requireOrgContext } from "@/shared/auth/guards";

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

describe("Web role routing & guards (V2-04)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public-key");
  });

  it("identifies mobile-only CUSTOMER and TECHNICIAN roles accurately", () => {
    expect(isMobileOnlyRole(["CUSTOMER"])).toBe(true);
    expect(isMobileOnlyRole(["TECHNICIAN"])).toBe(true);
    expect(isMobileOnlyRole(["CUSTOMER", "TECHNICIAN"])).toBe(true);
    expect(isMobileOnlyRole(["ORGANIZATION", "CUSTOMER"])).toBe(false);
    expect(isMobileOnlyRole(["ADMIN", "CUSTOMER"])).toBe(false);
    expect(isMobileOnlyRole([])).toBe(false);
    expect(hasOrgPortalRole(["ORGANIZATION"])).toBe(true);
    expect(isAdminRole(["ADMIN"])).toBe(true);
  });

  it("redirects mobile-only CUSTOMER and TECHNICIAN with 0 memberships to /unauthorized?reason=mobile_only instead of /register/org", async () => {
    mockAuthenticatedUser(["TECHNICIAN"]);
    mocks.listMyMemberships.mockResolvedValue([]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/unauthorized?reason=mobile_only");

    mockAuthenticatedUser(["CUSTOMER"]);
    mocks.listMyMemberships.mockResolvedValue([]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/unauthorized?reason=mobile_only");
  });

  it("redirects global ADMIN with 0 org memberships to /admin", async () => {
    mockAuthenticatedUser(["ADMIN"]);
    mocks.listMyMemberships.mockResolvedValue([]);
    await expect(requireOrgContext()).rejects.toThrow("NEXT_REDIRECT:/admin");
  });

  it("preserves /register/org onboarding for fresh non-mobile accounts with 0 memberships and no portal role", async () => {
    mockAuthenticatedUser([]);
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

  it("honors explicit /register/org next redirect during login while keeping default role landings through /org membership check", () => {
    expect(resolveAuthRedirect("/register/org", ["CUSTOMER"])).toBe("/register/org");
    expect(resolveAuthRedirect(null, ["ADMIN"])).toBe("/admin");
    expect(resolveAuthRedirect(null, ["TECHNICIAN"])).toBe("/org");
    expect(resolveAuthRedirect(null, ["CUSTOMER"])).toBe("/org");
    expect(resolveAuthRedirect(null, ["ORGANIZATION"])).toBe("/org");
  });
});

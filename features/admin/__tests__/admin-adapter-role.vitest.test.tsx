import { describe, expect, it } from "vitest";
import { resolveSupabaseRole } from "../api/admin.adapter";

describe("resolveSupabaseRole", () => {
  it("ignores untrusted user_metadata.role spoofing", () => {
    expect(
      resolveSupabaseRole({
        id: "u-spoof",
        user_metadata: { role: "ADMIN", full_name: "Attacker" },
        app_metadata: {},
      })
    ).toBe("CUSTOMER");
  });

  it("returns UNASSIGNED for MANAGED accounts without assigned roles", () => {
    expect(
      resolveSupabaseRole({
        id: "u-managed",
        app_metadata: { account_type: "MANAGED" },
      })
    ).toBe("UNASSIGNED");
  });

  it("uses trusted dbRoles or app_metadata roles and respects precedence", () => {
    expect(
      resolveSupabaseRole(
        { id: "u-tech", app_metadata: { account_type: "MANAGED" } },
        ["TECHNICIAN"]
      )
    ).toBe("TECHNICIAN");

    expect(
      resolveSupabaseRole(
        { id: "u-multi", app_metadata: { user_roles: ["CUSTOMER", "ORGANIZATION"] } },
        ["TECHNICIAN"]
      )
    ).toBe("ORGANIZATION");
  });
});

import { describe, expect, it } from "vitest";
import { isSupabaseUserSuspended, resolveSupabaseRole } from "../api/admin.adapter";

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
    ).toBe("TECHNICIAN");

    expect(
      resolveSupabaseRole(
        { id: "u-admin", app_metadata: { user_roles: ["ADMIN", "ORGANIZATION"] } },
        ["TECHNICIAN"]
      )
    ).toBe("ADMIN");
  });
});

describe("isSupabaseUserSuspended", () => {
  it("recognizes app_metadata.user_status and future vs expired banned_until", () => {
    expect(
      isSupabaseUserSuspended({
        id: "u-expired",
        banned_until: "2020-01-01T00:00:00Z",
        app_metadata: {},
      })
    ).toBe(false);

    expect(
      isSupabaseUserSuspended({
        id: "u-future",
        banned_until: "2099-01-01T00:00:00Z",
        app_metadata: {},
      })
    ).toBe(true);

    expect(
      isSupabaseUserSuspended({
        id: "u-suspended",
        banned_until: null,
        app_metadata: { user_status: "SUSPENDED" },
      })
    ).toBe(true);

    expect(
      isSupabaseUserSuspended({
        id: "u-banned",
        banned_until: null,
        app_metadata: { user_status: "BANNED" },
      })
    ).toBe(true);

    expect(
      isSupabaseUserSuspended({
        id: "u-active",
        banned_until: null,
        app_metadata: { user_status: "ACTIVE" },
      })
    ).toBe(false);
  });
});

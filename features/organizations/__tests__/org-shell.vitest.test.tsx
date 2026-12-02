import { describe, expect, it } from "vitest";
import { buildOrgNavGroups } from "@/features/organizations/components/org-shell";

describe("OrgShell domain-grouped navigation", () => {
  it("hides Commerce destinations for SERVICE-only organizations and uses consolidated routes", () => {
    const groups = buildOrgNavGroups("SERVICE");
    const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
    expect(hrefs).toEqual([
      "/org",
      "/org/operations",
      "/org/workforce",
      "/org/services",
      "/org/warranties",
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
});

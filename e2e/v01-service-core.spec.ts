import { expect, test } from "@playwright/test";

const isLive = String(process.env.HOMECARE_E2E_LIVE ?? "").toLowerCase() === "true";

const COMMERCE_PATH_PATTERN = /\/api\/(?:v1|gateway)\/(?:orders|products|merchant|payments\/vnpay)/i;

test.describe("HomeCare v0.1 Service-Only Core Web E2E", () => {
  test("unauthenticated visitors are redirected to login for protected Org and Admin v0.1 routes", async ({
    page,
  }) => {
    for (const target of ["/org/operations", "/org/warranties", "/admin/disputes", "/admin/warranties"]) {
      await page.goto(target);
      await expect(page).toHaveURL(new RegExp(`/login\\?next=${encodeURIComponent(target).replace(/\//g, "%2F")}|/login`));
    }
  });

  test("org service portal operates end-to-end without Commerce traffic and is denied /admin (live)", async ({
    page,
  }) => {
    test.skip(!isLive, "Requires HOMECARE_E2E_LIVE=true with live Gateway and Supabase Auth");

    const commerceRequests: string[] = [];
    page.on("request", (req) => {
      if (COMMERCE_PATH_PATTERN.test(req.url())) {
        commerceRequests.push(req.url());
      }
    });

    await page.goto("/login");
    await page.getByLabel("Email").fill("org@homecare.com");
    await page.getByRole("textbox", { name: "Mật khẩu" }).fill("Homecare@2026");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/org$/, { timeout: 25_000 });

    // RBAC boundary: Org actor cannot enter /admin
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/(unauthorized|org)/);

    // Core v0.1 service-only pages
    await page.goto("/org/operations");
    await expect(page.getByRole("heading", { name: "Vận hành dịch vụ" })).toBeVisible();

    await page.goto("/org/services");
    await expect(page.locator("main")).toBeVisible();

    await page.goto("/org/workforce");
    await expect(page.locator("main")).toBeVisible();

    await page.goto("/org/warranties");
    await expect(page.getByRole("heading", { name: "Bảo hành điện tử" })).toBeVisible();

    expect(commerceRequests).toEqual([]);
  });

  test("admin verifies v0.1 organizations, disputes, and warranties portals (live)", async ({
    page,
  }) => {
    test.skip(!isLive, "Requires HOMECARE_E2E_LIVE=true with live Gateway and Supabase Auth");

    await page.goto("/login");
    await page.getByLabel("Email").fill("admin@homecare.com");
    await page.getByRole("textbox", { name: "Mật khẩu" }).fill("Homecare@2026");
    await page.getByRole("button", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/admin$/, { timeout: 25_000 });

    await page.goto("/admin/organizations");
    await expect(page.getByRole("heading", { name: "Quản lý Tổ chức đối tác" })).toBeVisible();

    await page.goto("/admin/disputes");
    await expect(page.locator("main")).toBeVisible();

    await page.goto("/admin/warranties");
    await expect(page.locator("main")).toBeVisible();

    await page.goto("/admin/reviews");
    await expect(page.locator("main")).toBeVisible();
  });
});

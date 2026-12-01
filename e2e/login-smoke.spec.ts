import { expect, test } from "@playwright/test";

test("portal login form is reachable and validates required credentials", async ({ page }) => {
  await page.goto("/login?next=%2Forg%2Fbookings");

  await expect(page.getByText("Đăng nhập HomeCare Portal")).toBeVisible();
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByText("Email không hợp lệ")).toBeVisible();
  await expect(page.getByText("Mật khẩu tối thiểu 6 ký tự")).toBeVisible();
});

test("a guest can resume signup and open organization registration with the new session", async ({ page }) => {
  const email = "owner@example.com";
  const user = {
    id: "00000000-0000-4000-8000-000000000001",
    aud: "authenticated",
    email,
    app_metadata: {},
    user_metadata: {},
  };
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await page.route("**/auth/v1/signup", (route) =>
    route.fulfill({ headers: cors, json: { user } }),
  );
  await page.route("**/auth/v1/verify", async (route) => {
    expect(route.request().postDataJSON()).toMatchObject({ email, token: "123456", type: "signup" });
    await route.fulfill({
      headers: cors,
      json: {
        access_token: "test-token",
        refresh_token: "test-refresh-token",
        token_type: "bearer",
        expires_in: 3600,
        user,
      },
    });
  });
  await page.route((url) => url.pathname === "/register/org", async (route) => {
    expect(route.request().isNavigationRequest()).toBe(true);
    expect(await route.request().headerValue("cookie")).toMatch(/sb-[^=]+-auth-token=/);
    await route.fulfill({ contentType: "text/html; charset=utf-8", body: "<h1>Đăng ký tổ chức</h1>" });
  });

  await page.goto("/");
  await page.getByRole("link", { name: "Đăng ký đối tác", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Tạo tài khoản" })).toHaveAttribute("aria-selected", "true", { timeout: 10_000 });
  await page.getByLabel("Họ và tên").fill("Test Owner");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill("test-password");
  await page.getByLabel("Xác nhận mật khẩu").fill("test-password");
  await page.getByRole("button", { name: "Tạo tài khoản", exact: true }).click();
  await expect(page.getByLabel(/Mã xác thực email/)).toBeVisible();

  await page.reload();
  const code = page.getByLabel(/Mã xác thực email/);
  await expect(code).toHaveValue("");
  await code.fill("123456");
  await page.getByRole("button", { name: "Xác nhận mã OTP" }).click();

  await expect(page).toHaveURL(/\/register\/org$/);
  await expect(page.getByRole("heading", { name: "Đăng ký tổ chức" })).toBeVisible();
});

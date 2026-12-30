import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { extractRolesFromJwt } from "../shared/auth/roles";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env.HOMECARE_E2E_LIVE !== "true", "Requires approved Supabase DEV");

async function login(page: Page, portal: "org" | "admin") {
  const read = (file: string) => readFileSync(file, "utf8");
  const web: Record<string, string | undefined> = {
    ...(existsSync(".env") ? parseEnv(read(".env")) : {}),
    ...(existsSync(".env.local") ? parseEnv(read(".env.local")) : {}),
    ...process.env,
  };
  const origin = web.NEXT_PUBLIC_SUPABASE_URL;
  const email = portal === "admin" ? web.E2E_ADMIN_EMAIL : web.E2E_ORG_EMAIL;
  const password = web.E2E_DEMO_PASSWORD;
  const expectedSub = portal === "admin" ? web.E2E_ADMIN_SUB : web.E2E_ORG_SUB;
  const expectedRole = portal === "admin" ? "ADMIN" : "ORGANIZATION";
  if (!origin || !email || !password || web.NEXT_PUBLIC_USE_MOCK_API !== "false") {
    throw new Error(
      "Missing live E2E config: set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_USE_MOCK_API=false, E2E_ADMIN_EMAIL, E2E_ORG_EMAIL, and E2E_DEMO_PASSWORD."
    );
  }
  let verified = false;
  await page.route("**/auth/v1/token**", async route => {
    if (new URL(route.request().url()).origin !== origin) return route.abort();
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    if (response.ok()) {
      const data = await response.json();
      const subOk = !expectedSub || data.user.id === expectedSub;
      verified = subOk && extractRolesFromJwt(data.access_token).includes(expectedRole);
    }
    await route.fulfill({ response });
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().startsWith(origin + "/auth/v1/token?") && r.request().method() === "POST"),
    page.getByRole("button", { name: "Đăng nhập", exact: true }).click(),
  ]);
  expect(response.status(), "Supabase DEV sign-in").toBe(200);
  expect(verified, "DEV subject and role match manifest").toBe(true);
  console.log(portal, "verified DEV identity and role");
  await expect(page).toHaveURL(new RegExp("/" + portal + "/?$"), { timeout: 15000 });
}

for (const portal of ["admin", "org"] as const) {
  test(`QA39 verified DEV ${portal}`, async ({ page }, info) => {
    test.setTimeout(180000);
    await login(page, portal);
    const routes = portal === "admin"
      ? [["organizations", "Quản lý Tổ chức đối tác"], ["reviews", "Kiểm duyệt Đánh giá"], ["catalog", "Dịch vụ & Sản phẩm"]]
      : [["operations", "Vận hành dịch vụ"], ["dispatch", "Điều phối công việc"], ["reviews", "Đánh giá khách hàng"], ["commerce", "Thương mại & Linh kiện"]];
    if (portal === "org") {
      await page.goto("/admin");
      await expect(page).toHaveURL(/\/(unauthorized|org)(?:\/|$)/);
      console.log("Org denied admin route");
    }
    for (const [route, title] of routes) {
      const url = `/${portal}/${route}`;
      await page.goto(url);
      const heading = page.getByRole("heading", { name: title });
      await expect.soft(heading, url).toBeVisible({ timeout: 8000 });
      if (!await heading.isVisible()) {
        console.log("Blocked route", url);
        if (new URL(page.url()).pathname === url && await page.getByRole("button", { name: "Đăng xuất" }).isVisible()) {
          const name = `QA39_web_${portal}_${route}_error.png`;
          const path = info.outputPath(name);
          await page.screenshot({ path, maskColor: "#d5dce3", mask: [page.locator("input,[data-sidebar=footer],tbody"), page.getByText(/@/)] });
          await info.attach(name, { path, contentType: "image/png" });
        }
        continue;
      }
      for (const phase of ["before", "after"]) {
        if (phase === "after") await page.reload();
        await expect(page).toHaveURL(new RegExp(url + "(?:[?]|$)"));
        await expect(heading).toBeVisible();
        await expect(page.getByRole("button", { name: "Đăng xuất" })).toBeVisible();
        await expect(page.getByText(/^Đang tải/i)).toHaveCount(0, { timeout: 15000 });
        if (route === "catalog" || route === "organizations") {
          await expect(page.locator("tbody tr")).not.toHaveCount(0);
        }
        await expect(page.locator('[data-slot="skeleton"]:visible')).toHaveCount(0, { timeout: 20000 });
        const unavailable = await page.getByText(/Không thể tải|Không tải được|Request failed|tạm thời không khả dụng|Lỗi tải/i).count();
        const name = `QA39_web_${portal}_${phase}_${route}${unavailable ? "_error" : ""}.png`;
        const path = info.outputPath(name);
        await page.screenshot({ path, maskColor: "#d5dce3", mask: [
          page.locator("input,[data-sidebar=footer],textarea"),
          page.locator(route === "catalog" ? "tbody a[href^='mailto:']" :
            route === "organizations" ? "tbody td:nth-child(2)" : "tbody"),
          page.getByText(/@|0\d{9}|[a-f0-9]{8}-[a-f0-9]{4}-/i),
        ] });
        await info.attach(name, { path, contentType: "image/png" });
        console.log(unavailable ? "Blocked route" : "Verified route", url, phase);
        expect.soft(unavailable, url + " load errors").toBe(0);
      }
    }
  });
}

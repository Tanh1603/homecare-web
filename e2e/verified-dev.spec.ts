import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { expect, test, type Page } from "@playwright/test";
import { extractRolesFromJwt } from "../shared/auth/roles";

test.use({ trace: "off", screenshot: "off", video: "off" });
test.skip(process.env.HOMECARE_E2E_LIVE !== "true", "Requires approved Supabase DEV");

async function login(page: Page, portal: "org" | "admin") {
  const read = (file: string) => readFileSync(file, "utf8");
  const web = parseEnv(read(existsSync(".env.local") ? ".env.local" : ".env"));
  const dev = parseEnv(read("../homecare-api/seed/.env.dev"));
  const seed = JSON.parse(read("../homecare-api/seed/reports/resolved-dev-seed.json"));
  const binding = seed.targetBinding;
  const origin = web.NEXT_PUBLIC_SUPABASE_URL;
  const actor = seed.identities[portal === "admin" ? "demoAdmin" : "owner_orgSgAc"];
  if (dev.SEED_TARGET_ENV !== "DEV" || dev.HOMECARE_DEV_SEED_APPROVED !== "true" ||
      binding.environment !== "DEV" || binding.authMode !== "supabase-dev" ||
      binding.gatewayUrl !== "http://127.0.0.1:8080" || web.NEXT_PUBLIC_USE_MOCK_API !== "false" ||
      web.NEXT_PUBLIC_API_BASE_URL !== "http://localhost:8080/api/v1" ||
      binding.supabaseProjectRef !== dev.DEV_APPROVED_SUPABASE_PROJECT_REF ||
      origin !== `https://${binding.supabaseProjectRef}.supabase.co` || origin !== dev.DEV_SUPABASE_URL ||
      binding.authIssuer !== origin + "/auth/v1" || !dev.DEV_DEMO_USER_PASSWORD ||
      seed.organizations.orgSgAc.status !== "APPROVED") throw Error("DEV binding mismatch");
  let verified = false;
  await page.route("**/auth/v1/token**", async route => {
    if (new URL(route.request().url()).origin !== origin) return route.abort();
    if (route.request().method() !== "POST") return route.continue();
    const response = await route.fetch({ maxRedirects: 0 });
    if (response.ok()) {
      const data = await response.json();
      verified = data.user.id === actor.sub && extractRolesFromJwt(data.access_token).includes(actor.role);
    }
    await route.fulfill({ response });
  });
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(actor.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(dev.DEV_DEMO_USER_PASSWORD);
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

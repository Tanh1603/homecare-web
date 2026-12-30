import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import HomePage from "@/app/page";

const mocks = vi.hoisted(() => ({
  getServerAuthContext: vi.fn(),
  listCategories: vi.fn(),
  listServices: vi.fn(),
  listProducts: vi.fn(),
}));

vi.mock("@/shared/auth/guards", () => ({
  getServerAuthContext: mocks.getServerAuthContext,
}));
vi.mock("@/features/storefront/api/storefront.server", () => ({
  storefrontServerApi: {
    listCategories: mocks.listCategories,
    listServices: mocks.listServices,
    listProducts: mocks.listProducts,
  },
  formatVnd: (amount?: number | null) =>
    amount == null ? "Liên hệ" : `${amount.toLocaleString("vi-VN")} ₫`,
}));
vi.mock("@/shared/ui/theme-toggle", () => ({
  ThemeToggle: () => <button type="button">Theme</button>,
}));

async function renderHome() {
  const page = await HomePage();
  render(page);
}

describe("Consumer Storefront home entry (/)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listCategories.mockResolvedValue([
      { id: "cat-1", code: "COOLING", name: "Điện lạnh" },
    ]);
    mocks.listServices.mockResolvedValue([
      {
        id: "srv-1",
        name: "Vệ sinh điều hòa",
        category: "COOLING",
        basePrice: 250000,
      },
    ]);
    mocks.listProducts.mockResolvedValue([
      {
        id: "prd-1",
        name: "Tụ điều hòa Daikin",
        brand: "Daikin",
        category: "PARTS",
        unitPrice: 185000,
        availableQty: 5,
      },
    ]);
  });
  afterEach(() => cleanup());

  it("renders the clean consumer storefront for guests without requiring auth", async () => {
    mocks.getServerAuthContext.mockResolvedValue(null);

    await renderHome();

    expect(screen.getByRole("link", { name: /Đăng nhập/i })).toHaveAttribute("href", "/login");
    expect(screen.getAllByRole("link", { name: /^Dịch vụ$/i })[0]).toHaveAttribute("href", "/services");
    expect(screen.getAllByRole("link", { name: /^Sản phẩm$/i })[0]).toHaveAttribute("href", "/products");
    expect(screen.getAllByRole("link", { name: /AI Tư vấn/i })[0]).toHaveAttribute("href", "/ai");
    expect(screen.getByText("Vệ sinh điều hòa")).toBeInTheDocument();
    expect(screen.getByText("Tụ điều hòa Daikin")).toBeInTheDocument();
  });

  it("renders authenticated header without portal switcher clutter", async () => {
    mocks.getServerAuthContext.mockResolvedValue({
      userId: "user-1",
      email: "customer@example.com",
      roles: ["CUSTOMER"],
    });

    await renderHome();

    expect(screen.getAllByRole("link", { name: /Tài khoản/i })[0]).toHaveAttribute("href", "/account");
    expect(screen.queryByRole("link", { name: /Đăng nhập/i })).not.toBeInTheDocument();
  });

  it("renders gracefully when backend catalog endpoints return empty", async () => {
    mocks.getServerAuthContext.mockResolvedValue(null);
    mocks.listCategories.mockResolvedValue([]);
    mocks.listServices.mockResolvedValue([]);
    mocks.listProducts.mockResolvedValue([]);

    await renderHome();

    expect(screen.getByRole("heading", { level: 1 })).toBeInTheDocument();
    expect(screen.getAllByRole("link", { name: /Dịch vụ/i })[0]).toHaveAttribute("href", "/services");
    expect(screen.getAllByRole("link", { name: /Sản phẩm/i })[0]).toHaveAttribute("href", "/products");
  });
});

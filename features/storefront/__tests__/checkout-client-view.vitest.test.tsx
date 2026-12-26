import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CheckoutClientView } from "../components/checkout-client-view";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  getCart: vi.fn(),
  listAddresses: vi.fn(),
  listAffiliatedServices: vi.fn(),
  clearCartInstallation: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: {
    getCart: mocks.getCart,
    listAddresses: mocks.listAddresses,
    listAffiliatedServices: mocks.listAffiliatedServices,
    clearCartInstallation: mocks.clearCartInstallation,
  },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

function makeCart(overrides: Record<string, unknown> = {}) {
  return {
    cartId: "cart-1",
    version: 2,
    merchantId: "mch-1",
    merchantName: "Shop A",
    items: [
      {
        id: "ci-1",
        productId: "prd-1",
        name: "Máy lạnh Daikin",
        unitPrice: 8_000_000,
        quantity: 1,
        availableQty: 5,
        active: true,
        installable: true,
        lineSubtotal: 8_000_000,
        issues: [],
      },
    ],
    installationOfferingId: null,
    installationProductId: null,
    subtotal: 8_000_000,
    totalQuantity: 1,
    validationIssues: [],
    ...overrides,
  };
}

function renderCheckout() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CheckoutClientView />
    </QueryClientProvider>
  );
}

describe("CheckoutClientView checkout total & installation pricing", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listAddresses.mockResolvedValue([
      { id: "addr-1", formattedAddress: "123 Lê Lợi, Q1", isDefault: true },
    ]);
  });

  afterEach(() => cleanup());

  it("displays exact product subtotal and enables checkout for COD without installation", async () => {
    mocks.getCart.mockResolvedValue(makeCart());

    renderCheckout();

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Đặt hàng \(COD\)/i })).toBeEnabled();
    });
    expect(screen.queryByText("Đang cập nhật")).not.toBeInTheDocument();
    expect(screen.getAllByText(/8\.000\.000/).length).toBeGreaterThanOrEqual(2);
  });

  it("displays exact product subtotal and enables checkout for VNPay without installation", async () => {
    mocks.getCart.mockResolvedValue(makeCart());

    renderCheckout();

    const vnpayRadio = await screen.findByLabelText(/Thanh toán trực tuyến VNPay/i);
    fireEvent.click(vnpayRadio);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /Thanh toán qua VNPay/i })).toBeEnabled();
    });
    expect(screen.queryByText("Đang cập nhật")).not.toBeInTheDocument();
    expect(screen.getAllByText(/8\.000\.000/).length).toBeGreaterThanOrEqual(2);
  });

  it("adds authoritative installation basePrice to subtotal and unlocks checkout after consent", async () => {
    mocks.getCart.mockResolvedValue(
      makeCart({
        installationOfferingId: "off-1",
        installationProductId: "prd-1",
      })
    );
    mocks.listAffiliatedServices.mockResolvedValue([
      {
        id: "off-1",
        providerId: "prov-1",
        providerName: "Điện lạnh A",
        name: "Lắp đặt máy lạnh tiêu chuẩn",
        category: "AC_REPAIR_INSTALL",
        basePrice: 500_000,
        pricingMode: "FIXED",
      },
    ]);

    renderCheckout();

    await waitFor(() => {
      expect(screen.getByText(/8\.500\.000/)).toBeInTheDocument();
    });
    expect(screen.getByText(/Phí lắp đặt: 500\.000/)).toBeInTheDocument();

    const submitBtn = screen.getByRole("button", { name: /Thanh toán qua VNPay/i });
    expect(submitBtn).toBeDisabled();

    fireEvent.click(screen.getByRole("checkbox"));
    expect(submitBtn).toBeEnabled();
  });

  it("preserves explicit zero-price installation (basePrice = 0) and unlocks checkout after consent", async () => {
    mocks.getCart.mockResolvedValue(
      makeCart({
        installationOfferingId: "off-free",
        installationProductId: "prd-1",
      })
    );
    mocks.listAffiliatedServices.mockResolvedValue([
      {
        id: "off-free",
        providerId: "prov-1",
        providerName: "Điện lạnh A",
        name: "Lắp đặt miễn phí khuyến mãi",
        category: "AC_REPAIR_INSTALL",
        basePrice: 0,
        pricingMode: "FIXED",
      },
    ]);

    renderCheckout();

    await waitFor(() => {
      expect(screen.getByText(/Phí lắp đặt: 0/)).toBeInTheDocument();
    });
    expect(screen.queryByText("Đang cập nhật")).not.toBeInTheDocument();
    expect(screen.getAllByText(/8\.000\.000/).length).toBeGreaterThanOrEqual(2);

    const submitBtn = screen.getByRole("button", { name: /Thanh toán qua VNPay/i });
    expect(submitBtn).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(submitBtn).toBeEnabled();
  });

  it("disables checkout and never displays fake 0đ fee when installation metadata is unavailable", async () => {
    mocks.getCart.mockResolvedValue(
      makeCart({
        installationOfferingId: "off-1",
        installationProductId: "prd-1",
      })
    );
    mocks.listAffiliatedServices.mockRejectedValue(new Error("Network error"));

    renderCheckout();

    await waitFor(() => {
      expect(screen.getByText(/Không thể xác minh đơn giá/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Chưa xác định")).toBeInTheDocument();
    expect(screen.getByText("Đang cập nhật")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Thanh toán qua VNPay/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Thử lại/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bỏ dịch vụ lắp đặt/i })).toBeInTheDocument();
  });
});

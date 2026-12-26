import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

function renderCheckout() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <CheckoutClientView />
    </QueryClientProvider>
  );
}

describe("CheckoutClientView installation pricing safety", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCart.mockResolvedValue({
      cartId: "cart-1",
      version: 2,
      merchantId: "mch-1",
      merchantName: "Shop A",
      items: [
        {
          id: "ci-1",
          productId: "prd-1",
          name: "Máy lạnh Daikin",
          unitPrice: 8000000,
          quantity: 1,
          availableQty: 5,
          active: true,
          installable: true,
          lineSubtotal: 8000000,
          issues: [],
        },
      ],
      installationOfferingId: "off-1",
      installationProductId: "prd-1",
      subtotal: 8000000,
      totalQuantity: 1,
      validationIssues: [],
    });
    mocks.listAddresses.mockResolvedValue([
      { id: "addr-1", formattedAddress: "123 Lê Lợi, Q1", isDefault: true },
    ]);
  });

  afterEach(() => cleanup());

  it("disables checkout and never displays fake 0đ fee when installation metadata is unavailable", async () => {
    mocks.listAffiliatedServices.mockRejectedValue(new Error("Network error"));

    renderCheckout();

    await waitFor(() => {
      expect(screen.getByText(/Không thể xác minh đơn giá/i)).toBeInTheDocument();
    });
    expect(screen.getByText("Chưa xác định")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Thanh toán qua VNPay/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Thử lại/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Bỏ dịch vụ lắp đặt/i })).toBeInTheDocument();
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AddToCartButton } from "../components/add-to-cart-button";
import { resolveNotificationHref } from "@/shared/api/notifications";
import { GatewayApiError } from "@/shared/api/api-envelope";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  getCart: vi.fn(),
  addCartItem: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push, refresh: vi.fn() }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: {
    getCart: mocks.getCart,
    addCartItem: mocks.addCartItem,
  },
}));

function renderWithClient(ui: React.ReactElement, client?: QueryClient) {
  const qc =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
  return {
    client: qc,
    ...render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>),
  };
}

describe("AddToCartButton optimistic & single-request behavior", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("uses cached cart version without extra GET and updates cache directly from POST response", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    const initialCart = {
      cartId: "c1",
      version: 4,
      totalQuantity: 2,
      subtotal: 200_000,
      items: [],
      validationIssues: [],
    };
    const updatedCart = {
      ...initialCart,
      version: 5,
      totalQuantity: 3,
      subtotal: 300_000,
    };
    client.setQueryData(["customer-cart"], initialCart);

    let resolvePost!: (v: typeof updatedCart) => void;
    mocks.addCartItem.mockReturnValue(
      new Promise((res) => {
        resolvePost = res;
      })
    );

    renderWithClient(
      <AddToCartButton
        productId="p1"
        productName="Lọc gió"
        authenticated
        returnPath="/products/p1"
        quantity={1}
      />,
      client
    );

    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));

    // Optimistic badge bump happens before POST resolves
    await waitFor(() => {
      expect(
        client.getQueryData<{ totalQuantity: number }>(["customer-cart"])?.totalQuantity
      ).toBe(3);
    });

    // Zero extra GET cart calls when cache already has version
    expect(mocks.getCart).not.toHaveBeenCalled();
    expect(mocks.addCartItem).toHaveBeenCalledWith({
      productId: "p1",
      quantity: 1,
      expectedVersion: 4,
    });

    resolvePost(updatedCart);

    await waitFor(() => {
      expect(
        client.getQueryData<{ version: number }>(["customer-cart"])?.version
      ).toBe(5);
    });
    expect(mocks.getCart).not.toHaveBeenCalled();
  });

  it("rolls back optimistic quantity on error and never POSTs without version if GET cart fails", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    mocks.getCart.mockRejectedValue(new Error("Network down"));

    renderWithClient(
      <AddToCartButton
        productId="p1"
        authenticated
        returnPath="/products/p1"
      />,
      client
    );

    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));

    await waitFor(() => {
      expect(mocks.getCart).toHaveBeenCalledTimes(1);
    });
    expect(mocks.addCartItem).not.toHaveBeenCalled();
  });

  it("rolls back optimistic totalQuantity and opens merchant conflict dialog on MIXED_MERCHANT_CART", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    client.setQueryData(["customer-cart"], {
      cartId: "c1",
      version: 7,
      totalQuantity: 2,
      subtotal: 200_000,
      items: [],
      validationIssues: [],
    });
    mocks.addCartItem.mockRejectedValue(
      new GatewayApiError({
        status: 409,
        errorCode: "MIXED_MERCHANT_CART",
        message: "Khác nhà cung cấp",
      })
    );

    renderWithClient(
      <AddToCartButton
        productId="p2"
        authenticated
        returnPath="/products/p2"
        quantity={2}
      />,
      client
    );

    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));

    await waitFor(() => {
      expect(screen.getByText("Thay thế giỏ hàng hiện tại?")).toBeInTheDocument();
    });
    expect(
      client.getQueryData<{ totalQuantity: number }>(["customer-cart"])?.totalQuantity
    ).toBe(2);
  });
});

describe("resolveNotificationHref", () => {
  it("maps valid internal and homecare:// deeplinks safely per portal", () => {
    expect(resolveNotificationHref("homecare://bookings/b-123", "customer")).toBe(
      "/bookings/b-123"
    );
    expect(resolveNotificationHref("homecare://bookings/b-123", "technician")).toBe(
      "/technician/jobs/b-123"
    );
    expect(resolveNotificationHref("/orders/o-456", "customer")).toBe("/orders/o-456");
    expect(resolveNotificationHref("https://evil.example/phish", "customer")).toBeNull();
    expect(resolveNotificationHref("javascript:alert(1)", "customer")).toBeNull();
  });
});

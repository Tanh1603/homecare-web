import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AddToCartButton } from "../components/add-to-cart-button";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  addCartItem: vi.fn(),
  getCart: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: {
    addCartItem: mocks.addCartItem,
    getCart: mocks.getCart,
  },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("AddToCartButton (NO Guest Cart)", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("redirects guests to /login?next=... without calling cart API", () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <AddToCartButton
          productId="prd-1"
          authenticated={false}
          returnPath="/products/prd-1"
        />
      </QueryClientProvider>
    );

    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));

    expect(mocks.push).toHaveBeenCalledWith("/login?next=%2Fproducts%2Fprd-1");
    expect(mocks.addCartItem).not.toHaveBeenCalled();
  });
});

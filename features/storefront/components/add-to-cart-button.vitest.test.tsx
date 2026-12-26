import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AddToCartButton } from "./add-to-cart-button";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  invalidateQueries: vi.fn(),
  addCartItem: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mocks.push }),
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}));
vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: { addCartItem: mocks.addCartItem },
}));
vi.mock("sonner", () => ({
  toast: { success: vi.fn(), error: vi.fn() },
}));

describe("AddToCartButton (NO Guest Cart)", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("redirects guests to /login?next=... without calling cart API", () => {
    render(
      <AddToCartButton
        productId="prd-1"
        authenticated={false}
        returnPath="/products/prd-1"
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /Thêm vào giỏ/i }));

    expect(mocks.push).toHaveBeenCalledWith("/login?next=%2Fproducts%2Fprd-1");
    expect(mocks.addCartItem).not.toHaveBeenCalled();
  });
});

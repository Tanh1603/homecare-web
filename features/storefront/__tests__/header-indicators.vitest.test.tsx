import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { HeaderCartIndicator } from "../components/header-indicators";

const mocks = vi.hoisted(() => ({
  getCart: vi.fn(),
}));

vi.mock("@/features/storefront/api/storefront.client", () => ({
  customerClientApi: {
    getCart: mocks.getCart,
    listNotifications: vi.fn().mockResolvedValue([]),
  },
}));

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return {
    client,
    ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>),
  };
}

describe("HeaderCartIndicator", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it("hides badge for guests and never fetches cart", () => {
    renderWithClient(<HeaderCartIndicator authenticated={false} />);
    expect(screen.getByRole("link", { name: "Giỏ hàng" })).toBeInTheDocument();
    expect(mocks.getCart).not.toHaveBeenCalled();
  });

  it("displays live totalQuantity and updates on cache change (add, edit, clear, 99+)", async () => {
    mocks.getCart.mockResolvedValue({ totalQuantity: 3, items: [] });
    const { client } = renderWithClient(<HeaderCartIndicator authenticated />);

    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Giỏ hàng (3 sản phẩm)" })).toBeInTheDocument();
    });
    expect(screen.getByRole("status")).toHaveTextContent("Giỏ hàng có 3 sản phẩm");

    // Simulate cap at 99+
    client.setQueryData(["customer-cart"], { totalQuantity: 120, items: [] });
    await waitFor(() => {
      expect(screen.getByText("99+")).toBeInTheDocument();
    });

    // Simulate clearing cart -> badge disappears
    client.setQueryData(["customer-cart"], { totalQuantity: 0, items: [] });
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Giỏ hàng" })).toBeInTheDocument();
    });
    expect(screen.queryByText("99+")).not.toBeInTheDocument();
  });
});

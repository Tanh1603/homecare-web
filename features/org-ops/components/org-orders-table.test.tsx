import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OrgOrdersTable } from "./org-orders-table";
import { orgOpsHttpApi } from "../api/org-ops.http";
import type { OrgOrderItem } from "../api/org-ops.adapter";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../api/org-ops.http", () => ({
  orgOpsHttpApi: {
    fulfillOrderLine: vi.fn(),
    dispatchCodOrder: vi.fn(),
    deliverCodOrder: vi.fn(),
    recordCodDeliveryFailedReturn: vi.fn(),
  },
}));

const codOrder: OrgOrderItem = {
  id: "order-cod-1",
  buyerName: "Nguyễn Văn A",
  productName: "Bộ lọc điều hòa",
  quantity: 1,
  totalAmount: 900000,
  status: "CONFIRMED",
  paymentStatus: "UNPAID",
  paymentMethod: "COD",
  dispatchedAt: null,
  warrantyActivated: false,
  lines: [
    {
      id: "line-1",
      productId: "prod-1",
      productName: "Bộ lọc điều hòa",
      quantity: 1,
      deliveredQuantity: 0,
      unitPrice: 900000,
      lineTotal: 900000,
      fulfillmentStatus: "PENDING",
    },
  ],
};

describe("OrgOrdersTable COD lifecycle", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows COD badge, hides per-line fulfillment, and dispatches then delivers COD order", async () => {
    const dispatched: OrgOrderItem = {
      ...codOrder,
      dispatchedAt: "2026-12-14T10:00:00Z",
    };
    const delivered: OrgOrderItem = {
      ...dispatched,
      status: "DELIVERED",
      paymentStatus: "PAID",
      codCollectedAmount: 900000,
      codCollectedAt: "2026-12-14T11:00:00Z",
    };
    vi.mocked(orgOpsHttpApi.dispatchCodOrder).mockResolvedValue(dispatched);
    vi.mocked(orgOpsHttpApi.deliverCodOrder).mockResolvedValue(delivered);

    render(<OrgOrdersTable organizationId="org-1" initialOrders={[codOrder]} />);

    expect(screen.getByText("COD")).toBeTruthy();

    // Open order detail inspector
    fireEvent.click(screen.getByRole("button", { name: /chi tiết/i }));

    // Per-line fulfillment button must NOT appear for COD
    expect(screen.queryByRole("button", { name: /xác nhận đã giao/i })).toBeNull();

    // Step 1: Dispatch COD
    fireEvent.click(screen.getByRole("button", { name: /xuất hàng \(cod\)/i }));
    await waitFor(() =>
      expect(orgOpsHttpApi.dispatchCodOrder).toHaveBeenCalledWith("org-1", "order-cod-1")
    );

    // Step 2: Deliver & collect COD
    const deliverBtn = await screen.findByRole("button", { name: /giao đủ & thu cod/i });
    fireEvent.click(deliverBtn);
    await waitFor(() =>
      expect(orgOpsHttpApi.deliverCodOrder).toHaveBeenCalledWith("org-1", "order-cod-1", {
        collectedAmount: 900000,
      })
    );
  });
});

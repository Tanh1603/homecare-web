import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrgReturnsTable } from "./org-returns-table";
import { orgOpsHttpApi } from "../api/org-ops.http";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("../api/org-ops.http", () => ({
  orgOpsHttpApi: {
    resolveOrderReturn: vi.fn(),
    receiveOrderReturn: vi.fn(),
    claimManualRefund: vi.fn(),
    takeoverManualRefund: vi.fn(),
    confirmManualRefund: vi.fn(),
  },
}));

const pendingRefund = {
  id: "return-1",
  orderId: "order-1",
  orderLineId: "line-1",
  productId: "product-1",
  productName: "Máy lọc không khí",
  buyerName: "Khách hàng",
  returnType: "REFUND",
  quantity: 1,
  reason: "Không phù hợp",
  status: "APPROVED_PENDING_MANUAL_REFUND",
  createdAt: "2026-11-17T00:00:00Z",
  version: 3,
};

describe("OrgReturnsTable manual refund", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => cleanup());

  it("does not expose manual refund confirmation to staff", () => {
    render(
      <OrgReturnsTable
        organizationId="org-1"
        currentUserRole="ORG_STAFF"
        initialReturns={[pendingRefund]}
      />
    );

    expect(screen.queryByRole("button", { name: /xác nhận hoàn tiền/i })).toBeNull();
  });

  it("lets the owner confirm a pending manual refund with a transfer reference", async () => {
    vi.mocked(orgOpsHttpApi.confirmManualRefund).mockResolvedValue({
      ...pendingRefund,
      status: "REFUNDED",
    });
    render(
      <OrgReturnsTable
        organizationId="org-1"
        currentUserRole="ORG_OWNER"
        initialReturns={[pendingRefund]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /xác nhận hoàn tiền/i }));
    fireEvent.change(screen.getByLabelText(/mã giao dịch/i), {
      target: { value: "BANK-REF-123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận" }));

    await waitFor(() =>
      expect(orgOpsHttpApi.confirmManualRefund).toHaveBeenCalledWith(
        "org-1",
        "order-1",
        "return-1",
        "BANK-REF-123",
        3
      )
    );
    expect(await screen.findByText("Đã hoàn tiền")).toBeTruthy();
  });

  it("supports receiving an approved return with condition inspection", async () => {
    const approvedReturn = {
      ...pendingRefund,
      id: "return-approved-1",
      status: "APPROVED",
    };
    vi.mocked(orgOpsHttpApi.receiveOrderReturn).mockResolvedValue({
      ...approvedReturn,
      status: "APPROVED_PENDING_MANUAL_REFUND",
      receivedCondition: "DAMAGED",
      refundReference: "RF-12345678-AABBCCDD",
    });

    render(
      <OrgReturnsTable
        organizationId="org-1"
        currentUserRole="ORG_OWNER"
        initialReturns={[approvedReturn]}
      />
    );

    fireEvent.click(screen.getByRole("button", { name: /nhận hàng hoàn/i }));
    fireEvent.change(screen.getByLabelText(/tình trạng hàng nhận lại/i), {
      target: { value: "DAMAGED" },
    });
    fireEvent.change(screen.getByLabelText(/ghi chú kiểm tra/i), {
      target: { value: "Vỡ vỏ hộp" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận nhận hàng" }));

    await waitFor(() =>
      expect(orgOpsHttpApi.receiveOrderReturn).toHaveBeenCalledWith(
        "org-1",
        "order-1",
        "return-approved-1",
        { condition: "DAMAGED", inspectionNote: "Vỡ vỏ hộp" },
        3
      )
    );
  });

  it("shows Claim primary action when flag is ON and unclaimed, and Takeover (no direct Confirm) when claimed by another owner", async () => {
    const unclaimed = {
      ...pendingRefund,
      id: "return-unclaimed",
      refundAmount: 450000,
      refundReference: "RF-11112222-AABBCCDD",
      refundStatus: "PENDING_MANUAL_REFUND",
    };
    const claimedByOther = {
      ...pendingRefund,
      id: "return-other-claim",
      refundAmount: 450000,
      refundReference: "RF-33334444-EEFFGGHH",
      refundStatus: "PROCESSING_MANUAL",
      claimedByProfileId: "owner-other",
      claimVersion: 2,
      claimExpiresAt: "2020-01-01T00:00:00Z", // overdue
    };
    vi.mocked(orgOpsHttpApi.takeoverManualRefund).mockResolvedValue({
      ...claimedByOther,
      claimedByProfileId: "owner-me",
      claimVersion: 3,
    });

    render(
      <OrgReturnsTable
        organizationId="org-1"
        currentUserRole="ORG_OWNER"
        currentUserId="owner-me"
        manualRefundClaimEnabled
        initialReturns={[unclaimed, claimedByOther]}
      />
    );

    // Unclaimed row shows Claim, not Confirm
    expect(screen.getByRole("button", { name: /nhận trách nhiệm/i })).toBeTruthy();
    // Claimed-by-other row shows OVERDUE badge and Takeover, NOT Confirm
    expect(screen.getByText(/OVERDUE/i)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /xác nhận hoàn tiền/i })).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /kiểm tra & tiếp quản/i }));
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.change(screen.getByLabelText(/lý do tiếp quản/i), {
      target: { value: "Đã kiểm tra sao kê" },
    });
    fireEvent.click(screen.getByRole("button", { name: /xác nhận tiếp quản/i }));

    await waitFor(() =>
      expect(orgOpsHttpApi.takeoverManualRefund).toHaveBeenCalledWith(
        "org-1",
        "order-1",
        "return-other-claim",
        {
          statementChecked: true,
          note: "Đã kiểm tra sao kê",
          expectedClaimVersion: 2,
        },
        3
      )
    );
  });

  it("fails closed and hides confirm when currentUserId is missing on a claimed refund", () => {
    const claimed = {
      ...pendingRefund,
      id: "return-claimed-no-identity",
      refundStatus: "PROCESSING_MANUAL",
      claimedByProfileId: "owner-A",
      claimVersion: 1,
    };

    render(
      <OrgReturnsTable
        organizationId="org-1"
        currentUserRole="ORG_OWNER"
        initialReturns={[claimed]}
      />
    );

    expect(screen.queryByRole("button", { name: /xác nhận hoàn tiền/i })).toBeNull();
  });
});

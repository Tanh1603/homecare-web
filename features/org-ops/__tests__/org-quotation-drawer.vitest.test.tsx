import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { OrgQuotationDrawer } from "../components/org-quotation-drawer";
import type { OrgServiceRequestItem } from "../api/org-ops.adapter";

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

const BASE_REQUEST: OrgServiceRequestItem = {
  id: "req-1",
  requesterProfileId: "cust-1",
  requestType: "SURVEY",
  requesterName: "Nguyễn Văn A",
  serviceCategory: "AC_REPAIR",
  priceType: "QUOTE_REQUIRED",
  requiresOnsiteSurvey: true,
  inspectionFee: 100000,
  preferredStart: "2026-12-01T08:00:00Z",
  address: "123 Lê Lợi, Q.1, TP.HCM",
  status: "QUOTATION_PENDING",
  createdAt: "2026-12-01T08:00:00Z",
};

describe("OrgQuotationDrawer dirty state guard", () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("prompts inline discard confirmation before closing when quotation draft is modified", () => {
    const onClose = vi.fn();
    const qc = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    render(
      <QueryClientProvider client={qc}>
        <OrgQuotationDrawer
          organizationId="org-1"
          quoteTarget={BASE_REQUEST}
          revisedBookingTarget={null}
          surveyReport={null}
          onClose={onClose}
          onOpenPayment={vi.fn()}
          onIssued={vi.fn()}
        />
      </QueryClientProvider>
    );

    const priceInput = screen.getByLabelText(/Đơn giá/i);
    fireEvent.change(priceInput, { target: { value: "250000" } });
    fireEvent.change(screen.getByLabelText(/Ghi chú/i), {
      target: { value: "Thay tụ quạt dàn nóng" },
    });

    fireEvent.click(screen.getByRole("button", { name: /^Hủy$/i }));
    expect(onClose).not.toHaveBeenCalled();

    expect(
      screen.getByRole("button", { name: /^Bỏ thay đổi$/i })
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Tiếp tục sửa$/i }));
    expect(onClose).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: /^Hủy$/i }));
    fireEvent.click(screen.getByRole("button", { name: /^Bỏ thay đổi$/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

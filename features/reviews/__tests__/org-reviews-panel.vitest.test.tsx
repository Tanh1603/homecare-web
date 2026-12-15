import * as React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OrgReviewsPanel } from "../components/org-reviews-panel";
import { reviewsHttpApi } from "../api/reviews.http";

vi.mock("../api/reviews.http", () => ({
  reviewsHttpApi: {
    orgListProductsForFilter: vi.fn(),
    orgGetServiceReviewSummary: vi.fn(),
    orgListServiceReviews: vi.fn(),
    orgGetProductReviewSummary: vi.fn(),
    orgListProductReviews: vi.fn(),
  },
}));

function renderWithQuery(ui: React.ReactElement) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

describe("OrgReviewsPanel", () => {
  afterEach(() => {
    cleanup();
  });

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(reviewsHttpApi.orgListProductsForFilter).mockResolvedValue([
      { id: "prod-1", name: "Remote máy lạnh Daikin" },
    ]);
    vi.mocked(reviewsHttpApi.orgGetServiceReviewSummary).mockResolvedValue({
      targetType: "SERVICE_BOOKING",
      targetId: "prov-1",
      ratingAvg: 4.6,
      reviewCount: 10,
      distribution: { "1": 0, "2": 1, "3": 1, "4": 2, "5": 6 },
    });
    vi.mocked(reviewsHttpApi.orgListServiceReviews).mockResolvedValue({
      items: [
        {
          id: "rev-1",
          authorName: "Nguyễn M.",
          targetType: "SERVICE_BOOKING",
          targetId: "prov-1",
          rating: 5,
          comment: "Làm việc cẩn thận",
          verified: true,
          editCount: 0,
          createdAt: "2026-12-15T08:00:00Z",
        },
      ],
      pagination: { page: 1, size: 10, totalItems: 10, totalPages: 1 },
    });
    vi.mocked(reviewsHttpApi.orgGetProductReviewSummary).mockResolvedValue({
      targetType: "PRODUCT_ORDER_LINE",
      targetId: null,
      ratingAvg: 0,
      reviewCount: 0,
      distribution: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    });
    vi.mocked(reviewsHttpApi.orgListProductReviews).mockResolvedValue({
      items: [],
      pagination: { page: 1, size: 10, totalItems: 0, totalPages: 1 },
    });
  });

  it("renders service review summary, distribution, list, and forbids admin/reply controls", async () => {
    renderWithQuery(<OrgReviewsPanel organizationId="org-1" />);

    await waitFor(() => {
      expect(screen.getByText("4,6")).toBeInTheDocument();
      expect(screen.getByText("10 đánh giá đã công khai")).toBeInTheDocument();
      expect(screen.getByText("Làm việc cẩn thận")).toBeInTheDocument();
    });

    expect(screen.queryByText(/Ẩn đánh giá/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Resync/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Phản hồi/i)).not.toBeInTheDocument();
  });

  it("switches to product tab and displays Chưa có đánh giá when reviewCount is 0", async () => {
    renderWithQuery(<OrgReviewsPanel organizationId="org-1" />);

    fireEvent.click(screen.getByRole("button", { name: "Đánh giá sản phẩm" }));

    await waitFor(() => {
      expect(screen.getByText("Chưa có đánh giá")).toBeInTheDocument();
    });
  });

  it("shows error state with retry button instead of empty state when API fails", async () => {
    vi.mocked(reviewsHttpApi.orgListServiceReviews).mockRejectedValueOnce(new Error("503 Unavailable"));
    renderWithQuery(<OrgReviewsPanel organizationId="org-1" />);

    await waitFor(() => {
      expect(screen.getByText(/Không tải được danh sách đánh giá/i)).toBeInTheDocument();
      expect(screen.getByRole("button", { name: /Thử lại/i })).toBeInTheDocument();
    });
  });
});

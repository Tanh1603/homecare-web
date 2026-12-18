import {
  extractPageItems,
  extractPaginationMeta,
  type PageResponse,
  type PaginationMeta,
} from "@/shared/api/api-envelope";
import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";

export interface AdminReviewItem {
  id: string;
  bookingId: string;
  providerId: string;
  authorProfileId: string;
  authorName?: string | null;
  rating: number;
  comment: string;
  status: "PUBLISHED" | "HIDDEN" | "DELETED" | string;
  editCount: number;
  editedAt?: string | null;
  hiddenReason?: string | null;
  hiddenBy?: string | null;
  hiddenAt?: string | null;
  restoredBy?: string | null;
  restoredAt?: string | null;
  restoreNote?: string | null;
  version?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ProviderRatingSnapshot {
  providerId: string;
  ratingAvg: number;
  reviewCount: number;
  calculatedAt: string;
}

export interface AdminResyncRatingResult {
  resyncedProviders: number;
  snapshots: ProviderRatingSnapshot[];
  outboxEnqueued?: number;
  deliveryStatus?: string;
}

export interface ProductRatingSnapshot {
  productId: string;
  ratingAvg: number;
  reviewCount: number;
  ratingRevision?: number;
  calculatedAt: string;
}

export interface AdminResyncProductRatingResult {
  resyncedProducts: number;
  snapshots: ProductRatingSnapshot[];
  outboxEnqueued?: number;
  deliveryStatus?: string;
}

export interface PublicReviewItem {
  id: string;
  authorName: string;
  targetType: string;
  targetId: string;
  rating: number;
  comment: string;
  verified: boolean;
  editCount: number;
  editedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface RatingSummary {
  targetType: string;
  targetId?: string | null;
  ratingAvg: number;
  reviewCount: number;
  distribution: Record<string, number>;
}

export interface OrgProductOption {
  id: string;
  name: string;
  ratingAvg?: number;
  reviewCount?: number;
}

export const reviewsHttpApi = {
  async adminListServiceReviews(params?: {
    status?: string;
    providerId?: string;
    rating?: number | null;
    q?: string;
    page?: number;
    size?: number;
  }): Promise<{ items: AdminReviewItem[]; pagination: PaginationMeta }> {
    const query: Record<string, string> = {
      page: String(params?.page ?? 1),
      size: String(params?.size ?? 20),
    };
    if (params?.status && params.status !== "ALL") query.status = params.status;
    if (params?.providerId?.trim()) query.providerId = params.providerId.trim();
    if (typeof params?.rating === "number") query.rating = String(params.rating);
    if (params?.q?.trim()) query.q = params.q.trim();

    const data = await requestGateway<PageResponse<AdminReviewItem> | AdminReviewItem[]>({
      method: "GET",
      url: "/admin/service-reviews",
      params: query,
      headers: gatewayHeaders({ personal: true }),
    });
    return {
      items: extractPageItems(data),
      pagination: extractPaginationMeta(data, params?.page ?? 1, params?.size ?? 20),
    };
  },

  async adminHideServiceReview(
    reviewId: string,
    reason: string,
    version?: number
  ): Promise<AdminReviewItem> {
    return requestGateway<AdminReviewItem>({
      method: "POST",
      url: `/admin/service-reviews/${encodeURIComponent(reviewId)}/hide`,
      headers: gatewayHeaders({ personal: true, version }),
      data: { reason: reason.trim() },
    });
  },

  async adminRestoreServiceReview(
    reviewId: string,
    note?: string,
    version?: number
  ): Promise<AdminReviewItem> {
    return requestGateway<AdminReviewItem>({
      method: "POST",
      url: `/admin/service-reviews/${encodeURIComponent(reviewId)}/restore`,
      headers: gatewayHeaders({ personal: true, version }),
      data: { note: note?.trim() || undefined },
    });
  },

  async adminResyncRating(providerId?: string): Promise<AdminResyncRatingResult> {
    return requestGateway<AdminResyncRatingResult>({
      method: "POST",
      url: "/admin/service-reviews/resync-rating",
      headers: gatewayHeaders({ personal: true }),
      data: providerId?.trim() ? { providerId: providerId.trim() } : {},
    });
  },

  async adminResyncProductRating(productId?: string): Promise<AdminResyncProductRatingResult> {
    return requestGateway<AdminResyncProductRatingResult>({
      method: "POST",
      url: "/admin/service-reviews/resync-product-rating",
      headers: gatewayHeaders({ personal: true }),
      data: productId?.trim() ? { productId: productId.trim() } : {},
    });
  },

  async orgListServiceReviews(
    organizationId: string,
    params?: { rating?: number | null; q?: string; page?: number; size?: number }
  ): Promise<{ items: PublicReviewItem[]; pagination: PaginationMeta }> {
    const query: Record<string, string> = {
      page: String(params?.page ?? 1),
      size: String(params?.size ?? 10),
    };
    if (typeof params?.rating === "number") query.rating = String(params.rating);
    if (params?.q?.trim()) query.q = params.q.trim();

    const data = await requestGateway<PageResponse<PublicReviewItem> | PublicReviewItem[]>({
      method: "GET",
      url: "/org/reviews/service",
      params: query,
      headers: gatewayHeaders({ organizationId }),
    });
    return {
      items: extractPageItems(data),
      pagination: extractPaginationMeta(data, params?.page ?? 1, params?.size ?? 10),
    };
  },

  async orgGetServiceReviewSummary(organizationId: string): Promise<RatingSummary> {
    return requestGateway<RatingSummary>({
      method: "GET",
      url: "/org/reviews/service/summary",
      headers: gatewayHeaders({ organizationId }),
    });
  },

  async orgListProductReviews(
    organizationId: string,
    params?: { productId?: string; rating?: number | null; q?: string; page?: number; size?: number }
  ): Promise<{ items: PublicReviewItem[]; pagination: PaginationMeta }> {
    const query: Record<string, string> = {
      page: String(params?.page ?? 1),
      size: String(params?.size ?? 10),
    };
    if (params?.productId?.trim()) query.productId = params.productId.trim();
    if (typeof params?.rating === "number") query.rating = String(params.rating);
    if (params?.q?.trim()) query.q = params.q.trim();

    const data = await requestGateway<PageResponse<PublicReviewItem> | PublicReviewItem[]>({
      method: "GET",
      url: "/org/reviews/products",
      params: query,
      headers: gatewayHeaders({ organizationId }),
    });
    return {
      items: extractPageItems(data),
      pagination: extractPaginationMeta(data, params?.page ?? 1, params?.size ?? 10),
    };
  },

  async orgGetProductReviewSummary(
    organizationId: string,
    productId?: string
  ): Promise<RatingSummary> {
    const params: Record<string, string> = {};
    if (productId?.trim()) params.productId = productId.trim();
    return requestGateway<RatingSummary>({
      method: "GET",
      url: "/org/reviews/products/summary",
      params,
      headers: gatewayHeaders({ organizationId }),
    });
  },

  async orgListProductsForFilter(organizationId: string): Promise<OrgProductOption[]> {
    const data = await requestGateway<PageResponse<OrgProductOption> | OrgProductOption[]>({
      method: "GET",
      url: "/products",
      params: { merchantId: organizationId, includeInactive: "true", page: "1", size: "100" },
      headers: gatewayHeaders({ scope: "organization", organizationId }),
    });
    return extractPageItems(data);
  },
};

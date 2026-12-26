import { gatewayFetch } from "@/shared/api/gateway-client";

export interface ServiceCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  iconUrl?: string | null;
  active?: boolean;
}

export interface ServiceItem {
  id: string;
  providerId: string;
  providerName?: string | null;
  name: string;
  category: string;
  categoryName?: string | null;
  description?: string | null;
  basePrice?: number | null;
  pricingMode?: string | null;
  ratingAvg?: number | null;
  reviewCount?: number | null;
  imageUrl?: string | null;
  publicationStatus?: string | null;
}

export interface ProductItem {
  id: string;
  merchantId: string;
  merchantName?: string | null;
  sku: string;
  name: string;
  category: string;
  brand: string;
  productType?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  unitPrice: number;
  availableQty: number;
  status: string;
  installable?: boolean;
  ratingAvg?: number | null;
  reviewCount?: number | null;
}

export interface CartItemDto {
  id: string;
  productId: string;
  sku?: string | null;
  name: string;
  brand?: string | null;
  category?: string | null;
  imageUrl?: string | null;
  unitPrice: number;
  quantity: number;
  availableQty: number;
  active: boolean;
  installable: boolean;
  targetDeviceId?: string | null;
  lineSubtotal: number;
  issues: string[];
}

export interface CartDto {
  cartId: string | null;
  version: number;
  merchantId: string | null;
  merchantName: string | null;
  items: CartItemDto[];
  installationOfferingId: string | null;
  installationProductId: string | null;
  subtotal: number;
  totalQuantity: number;
  validationIssues: string[];
  updatedAt?: string | null;
}

export interface ProviderSummary {
  id: string;
  name?: string | null;
  displayName?: string | null;
  description?: string | null;
  city?: string | null;
  ratingAvg?: number | null;
  reviewCount?: number | null;
  logoUrl?: string | null;
  verificationStatus?: string | null;
}

export interface PublicReviewItem {
  id: string;
  authorName?: string | null;
  rating: number;
  comment?: string | null;
  createdAt?: string | null;
}

interface PageEnvelope<T> {
  items?: T[];
  content?: T[];
  totalElements?: number;
  page?: number;
  size?: number;
}

function extractItems<T>(raw: T[] | PageEnvelope<T> | null | undefined): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return raw.items ?? raw.content ?? [];
}

export { formatVnd } from "@/features/storefront/lib/format";

export const storefrontServerApi = {
  async listCategories(): Promise<ServiceCategoryItem[]> {
    const raw = await gatewayFetch<ServiceCategoryItem[] | PageEnvelope<ServiceCategoryItem>>(
      "/service-categories",
      { scope: "personal" }
    );
    return extractItems(raw);
  },

  async listServices(params?: { q?: string; category?: string; size?: number }): Promise<ServiceItem[]> {
    const qs = new URLSearchParams({ size: String(params?.size ?? 8) });
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.category?.trim()) qs.set("category", params.category.trim());
    const raw = await gatewayFetch<ServiceItem[] | PageEnvelope<ServiceItem>>(
      `/services?${qs.toString()}`,
      { scope: "personal" }
    );
    return extractItems(raw);
  },

  async getService(id: string): Promise<ServiceItem> {
    return gatewayFetch<ServiceItem>(`/services/${encodeURIComponent(id)}`, {
      scope: "personal",
    });
  },

  async listProducts(params?: { q?: string; category?: string; size?: number }): Promise<ProductItem[]> {
    const qs = new URLSearchParams({ size: String(params?.size ?? 8) });
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.category?.trim()) qs.set("category", params.category.trim());
    const raw = await gatewayFetch<ProductItem[] | PageEnvelope<ProductItem>>(
      `/products?${qs.toString()}`,
      { scope: "personal" }
    );
    return extractItems(raw);
  },

  async getProduct(id: string): Promise<ProductItem> {
    return gatewayFetch<ProductItem>(`/products/${encodeURIComponent(id)}`, {
      scope: "personal",
    });
  },

  async getProvider(id: string): Promise<ProviderSummary> {
    return gatewayFetch<ProviderSummary>(`/providers/${encodeURIComponent(id)}`, {
      scope: "personal",
    });
  },

  async listProviderReviews(providerId: string): Promise<PublicReviewItem[]> {
    const raw = await gatewayFetch<PublicReviewItem[] | PageEnvelope<PublicReviewItem>>(
      `/providers/${encodeURIComponent(providerId)}/service-reviews?size=20`,
      { scope: "personal" }
    );
    return extractItems(raw);
  },

  async listProductReviews(productId: string): Promise<PublicReviewItem[]> {
    const raw = await gatewayFetch<PublicReviewItem[] | PageEnvelope<PublicReviewItem>>(
      `/products/${encodeURIComponent(productId)}/reviews?size=20`,
      { scope: "personal" }
    );
    return extractItems(raw);
  },
};

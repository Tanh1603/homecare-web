import { gatewayFetch } from "@/shared/api/gateway-client";

export interface ServiceCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  iconUrl?: string | null;
  thumbnailUrl?: string | null;
  active?: boolean;
}

export interface OfferingMediaItem {
  mediaId?: string | null;
  url?: string | null;
  sortOrder?: number | null;
}

export interface CoverageAreaItem {
  provinceCode?: string | null;
  provinceName?: string | null;
  wardCode?: string | null;
  wardName?: string | null;
}

export interface OfferingAttributeDetail {
  key?: string | null;
  label?: string | null;
  value?: unknown;
  unit?: string | null;
}

export interface ServiceItem {
  id: string;
  providerId: string;
  providerName?: string | null;
  name: string;
  category: string;
  categoryName?: string | null;
  description?: string | null;
  shortDescription?: string | null;
  basePrice?: number | null;
  priceType?: string | null;
  pricingMode?: string | null;
  estimatedDurationMinutes?: number | null;
  inspectionFee?: number | null;
  inspectionFeePolicy?: string | null;
  workmanshipDurationDays?: number | null;
  coverageAreas?: CoverageAreaItem[] | null;
  includedWork?: string | null;
  excludedWork?: string | null;
  preparationNotes?: string | null;
  thumbnailMediaId?: string | null;
  thumbnailUrl?: string | null;
  galleryMedia?: OfferingMediaItem[] | null;
  attributeDetails?: OfferingAttributeDetail[] | null;
  ratingAvg?: number | null;
  reviewCount?: number | null;
  providerRatingAvg?: number | null;
  providerReviewCount?: number | null;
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
  model?: string | null;
  productType?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  imageMediaId?: string | null;
  unitPrice: number;
  availableQty: number;
  reservedQty?: number | null;
  status: string;
  warrantyMonths?: number | null;
  returnWindowDays?: number | null;
  deviceEligibility?: string | null;
  warrantyStartTrigger?: string | null;
  defaultInstallCategory?: string | null;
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
  shortIntro?: string | null;
  detailedDescription?: string | null;
  city?: string | null;
  ratingAvg?: number | null;
  reviewCount?: number | null;
  logoUrl?: string | null;
  coverUrl?: string | null;
  publicPhone?: string | null;
  publicEmail?: string | null;
  identityVerified?: boolean | null;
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

export { formatVnd } from "@/shared/lib/utils";

export interface PublicLocationOption {
  officialCode: string;
  name: string;
  level?: string | null;
  parentCode?: string | null;
}

export const storefrontServerApi = {
  async listProvinces(): Promise<PublicLocationOption[]> {
    const raw = await gatewayFetch<PublicLocationOption[] | PageEnvelope<PublicLocationOption>>(
      "/locations/provinces",
      { scope: "personal" }
    );
    return extractItems(raw);
  },

  async listCategories(): Promise<ServiceCategoryItem[]> {
    const raw = await gatewayFetch<ServiceCategoryItem[] | PageEnvelope<ServiceCategoryItem>>(
      "/service-categories",
      { scope: "personal" }
    );
    return extractItems(raw);
  },

  async listServices(params?: {
    q?: string;
    category?: string;
    providerId?: string;
    priceType?: string;
    minPrice?: string;
    maxPrice?: string;
    provinceCode?: string;
    wardCode?: string;
    minRating?: string;
    sort?: string;
    size?: number;
    page?: number;
  }): Promise<ServiceItem[]> {
    const qs = new URLSearchParams({ size: String(params?.size ?? 8) });
    if (params?.page && params.page >= 1) qs.set("page", String(params.page));
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.category?.trim()) qs.set("category", params.category.trim());
    if (params?.providerId?.trim()) qs.set("providerId", params.providerId.trim());
    if (params?.priceType?.trim()) qs.set("priceType", params.priceType.trim());
    if (params?.minPrice?.trim()) qs.set("minPrice", params.minPrice.trim());
    if (params?.maxPrice?.trim()) qs.set("maxPrice", params.maxPrice.trim());
    if (params?.provinceCode?.trim()) qs.set("provinceCode", params.provinceCode.trim());
    if (params?.wardCode?.trim()) qs.set("wardCode", params.wardCode.trim());
    if (params?.minRating?.trim()) qs.set("minRating", params.minRating.trim());
    if (params?.sort?.trim()) qs.set("sort", params.sort.trim());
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

  async listProducts(params?: {
    q?: string;
    category?: string;
    minPrice?: string;
    maxPrice?: string;
    inStock?: string;
    sort?: string;
    size?: number;
    page?: number;
  }): Promise<ProductItem[]> {
    const qs = new URLSearchParams({ size: String(params?.size ?? 8) });
    if (params?.page && params.page >= 1) qs.set("page", String(params.page));
    if (params?.q?.trim()) qs.set("q", params.q.trim());
    if (params?.category?.trim()) qs.set("category", params.category.trim());
    if (params?.minPrice?.trim()) qs.set("minPrice", params.minPrice.trim());
    if (params?.maxPrice?.trim()) qs.set("maxPrice", params.maxPrice.trim());
    if (params?.inStock === "true") qs.set("inStock", "true");
    // commerce-service only allows Spring Data sort fields: createdAt, name, unitPrice, id
    if (params?.sort === "price_asc") qs.set("sort", "unitPrice,asc");
    else if (params?.sort === "price_desc") qs.set("sort", "unitPrice,desc");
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

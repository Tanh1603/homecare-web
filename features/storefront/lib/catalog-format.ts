import { resolveServiceCategoryName } from "@/shared/api/service-category-lookup";
import { formatVnd } from "@/shared/lib/utils";
import type {
  ProductItem,
  ProviderSummary,
  ServiceItem,
} from "@/features/storefront/api/storefront.server";

export function isQuoteService(service: Pick<ServiceItem, "priceType" | "pricingMode">): boolean {
  const mode = (service.priceType ?? service.pricingMode ?? "").toUpperCase();
  return mode === "QUOTE_REQUIRED";
}

export function formatServicePrice(
  service: Pick<
    ServiceItem,
    "priceType" | "pricingMode" | "basePrice" | "inspectionFee" | "inspectionFeePolicy"
  >
): string {
  if (isQuoteService(service)) {
    const policy = (service.inspectionFeePolicy ?? "").toUpperCase();
    const isNoFee = policy === "NO_FEE" || policy === "FREE";
    if (!isNoFee && service.inspectionFee != null && service.inspectionFee > 0) {
      return `Phí khảo sát ${formatVnd(service.inspectionFee)}`;
    }
    return "Báo giá sau khảo sát";
  }
  if (service.basePrice === 0) {
    return "Miễn phí";
  }
  if (service.basePrice != null && service.basePrice > 0) {
    return formatVnd(service.basePrice);
  }
  return "Chưa xác định";
}

export function resolveServiceImage(
  service: Pick<ServiceItem, "thumbnailUrl" | "galleryMedia" | "imageUrl">,
  fallbackUrl?: string | null
): string | null {
  return (
    service.thumbnailUrl ||
    service.galleryMedia?.find((m) => Boolean(m.url))?.url ||
    service.imageUrl ||
    fallbackUrl ||
    null
  );
}

/**
 * Only return a numeric star rating when there is at least 1 real review.
 * Prevents contradictory displays like "4.9 (0 đánh giá)" from seeded default averages.
 */
export function resolveServiceRating(
  service: Pick<
    ServiceItem,
    "ratingAvg" | "reviewCount" | "providerRatingAvg" | "providerReviewCount"
  >
): { rating: number; count: number } | null {
  if (service.ratingAvg != null && service.ratingAvg > 0 && (service.reviewCount ?? 0) > 0) {
    return { rating: service.ratingAvg, count: service.reviewCount! };
  }
  if (
    service.providerRatingAvg != null &&
    service.providerRatingAvg > 0 &&
    (service.providerReviewCount ?? 0) > 0
  ) {
    return { rating: service.providerRatingAvg, count: service.providerReviewCount! };
  }
  return null;
}

export function resolveProductRating(
  product: Pick<ProductItem, "ratingAvg" | "reviewCount">
): { rating: number; count: number } | null {
  if (product.ratingAvg != null && product.ratingAvg > 0 && (product.reviewCount ?? 0) > 0) {
    return { rating: product.ratingAvg, count: product.reviewCount! };
  }
  return null;
}

export function resolveProviderRating(
  provider: Pick<ProviderSummary, "ratingAvg" | "reviewCount"> | null | undefined
): { rating: number; count: number } | null {
  if (
    provider &&
    provider.ratingAvg != null &&
    provider.ratingAvg > 0 &&
    (provider.reviewCount ?? 0) > 0
  ) {
    return { rating: provider.ratingAvg, count: provider.reviewCount! };
  }
  return null;
}

export function isProviderVerified(
  provider: Pick<ProviderSummary, "identityVerified" | "verificationStatus"> | null | undefined
): boolean {
  if (!provider) return false;
  if (provider.identityVerified === true) return true;
  const st = (provider.verificationStatus ?? "").toUpperCase();
  return st === "VERIFIED" || st === "APPROVED";
}

export function formatDurationMinutes(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes} phút`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem > 0 ? `${hours} giờ ${rem} phút` : `${hours} giờ`;
}

export function formatInspectionFeePolicy(
  policy: string | null | undefined,
  inspectionFee?: number | null
): string | null {
  if (!policy) return null;
  const feePrefix =
    inspectionFee != null && inspectionFee > 0 ? `${formatVnd(inspectionFee)} — ` : "";
  switch (policy.toUpperCase()) {
    case "NO_FEE":
    case "FREE":
      return "Miễn phí khảo sát";
    case "CREDIT_FULL":
    case "DEDUCTED_FROM_TOTAL":
      return `${feePrefix}Khấu trừ 100% vào tổng chi phí khi thi công`;
    case "WAIVED_ON_PROCEED":
    case "WAIVED_IF_ACCEPTED":
      return `${feePrefix}Hoàn/miễn phí khảo sát khi đồng ý thi công`;
    case "NON_CREDITABLE":
    case "NON_REFUNDABLE":
    case "ALWAYS_CHARGED":
      return `${feePrefix}Không khấu trừ vào chi phí thi công`;
    default:
      return policy;
  }
}

export function formatProductType(type: string | null | undefined): string | null {
  if (!type) return null;
  switch (type.toUpperCase()) {
    case "APPLIANCE":
    case "LARGE_APPLIANCE":
      return "Thiết bị gia dụng lớn";
    case "SMALL_PART":
      return "Linh kiện nhỏ";
    case "MAJOR_PART":
      return "Linh kiện chính";
    case "SPARE_PART":
    case "PART":
      return "Linh kiện thay thế";
    case "SUPPLY":
    case "CONSUMABLE":
      return "Vật tư tiêu hao";
    case "TOOL":
      return "Dụng cụ kỹ thuật";
    case "ACCESSORY":
      return "Phụ kiện";
    default:
      return type;
  }
}

const PRODUCT_CATEGORY_LABELS: Readonly<Record<string, string>> = {
  AIR_CONDITIONER: "Máy lạnh & điều hòa",
  AC: "Máy lạnh & điều hòa",
  COOLING: "Điện lạnh",
  WASHING_MACHINE: "Máy giặt",
  WASHER: "Máy giặt",
  REFRIGERATOR: "Tủ lạnh",
  FRIDGE: "Tủ lạnh",
  WATER_HEATER: "Máy nước nóng",
  WATER_PURIFIER: "Máy lọc nước",
  AIR_PURIFIER: "Máy lọc không khí",
  KITCHEN: "Thiết bị nhà bếp",
  KITCHEN_APPLIANCE: "Thiết bị nhà bếp",
  VACUUM: "Robot & máy hút bụi",
  FAN: "Quạt điện & quạt trần",
  DRYER: "Máy sấy quần áo",
  SPARE_PARTS: "Linh kiện thay thế",
  PARTS: "Linh kiện thay thế",
  ACCESSORIES: "Phụ kiện gia dụng",
  ELECTRICAL: "Thiết bị điện",
  PLUMBING: "Thiết bị nước",
  APPLIANCE: "Thiết bị gia dụng",
  APPLIANCES: "Thiết bị gia dụng",
};

export function formatProductCategory(category: string | null | undefined): string {
  if (!category) return "Thiết bị gia dụng";
  const key = category.trim().toUpperCase();
  if (PRODUCT_CATEGORY_LABELS[key]) return PRODUCT_CATEGORY_LABELS[key];
  return resolveServiceCategoryName(category);
}

export function formatDeviceType(deviceType: string | null | undefined): string | null {
  if (!deviceType) return null;
  const key = deviceType.trim().toUpperCase();
  return PRODUCT_CATEGORY_LABELS[key] ?? resolveServiceCategoryName(deviceType);
}

export function formatWarrantyStartTrigger(trigger: string | null | undefined): string | null {
  if (!trigger) return null;
  switch (trigger.toUpperCase()) {
    case "DELIVERY":
    case "DELIVERY_DATE":
    case "ON_DELIVERY":
    case "ORDER_DELIVERED":
      return "Tính từ ngày giao hàng";
    case "INSTALLATION":
    case "INSTALLATION_DATE":
    case "ON_INSTALLATION":
    case "INSTALLATION_ACCEPTED":
    case "COMPLETION":
      return "Tính từ ngày nghiệm thu lắp đặt";
    case "PURCHASE":
    case "PURCHASE_DATE":
    case "ORDER_CREATED":
      return "Tính từ ngày mua hàng";
    default:
      return trigger;
  }
}

export function formatDeviceEligibility(eligibility: string | null | undefined): string | null {
  if (!eligibility) return null;
  switch (eligibility.toUpperCase()) {
    case "OPTIONAL":
    case "DEVICE_ELIGIBLE":
      return "Hỗ trợ gắn thiết bị gia đình (không bắt buộc)";
    case "REQUIRED":
      return "Cần chọn thiết bị tương thích";
    case "NONE":
    case "NO_DEVICE":
    case "NOT_APPLICABLE":
      return "Dùng độc lập";
    default:
      return eligibility;
  }
}

export function formatCompatibilityMode(mode: string | null | undefined): string | null {
  if (!mode) return null;
  switch (mode.toUpperCase()) {
    case "NONE":
    case "COMPATIBILITY_NONE":
    case "NOT_APPLICABLE":
      return "Áp dụng chung (không giới hạn thiết bị)";
    case "OPTIONAL":
      return "Khuyến nghị chọn thiết bị trước khi đặt";
    case "REQUIRED":
      return "Yêu cầu thiết bị tương thích";
    default:
      return mode;
  }
}

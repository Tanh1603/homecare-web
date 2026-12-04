import {
  resolveServiceCategoryName,
  type ServiceCategoryItem,
} from "@/shared/api/service-category-lookup";

export const PURPOSE_LABELS: Readonly<Record<string, string>> = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Xử lý bảo hành",
};

export function getServiceCategoryLabel(
  code: string,
  lookup?: ReadonlyMap<string, ServiceCategoryItem>
): string {
  return resolveServiceCategoryName(code, lookup);
}

export function formatBookingServiceName(
  name: string,
  lookup?: ReadonlyMap<string, ServiceCategoryItem>
): string {
  const category = /^([A-Z][A-Z0-9_]*)\s*\(([A-Z_]+)\)$/.exec(name);
  if (!category) return resolveServiceCategoryName(name, lookup);
  const resolved = resolveServiceCategoryName(category[1], lookup);
  if (resolved !== category[1]) return resolved;
  return PURPOSE_LABELS[category[2]] ?? "Dịch vụ";
}

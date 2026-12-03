export interface ServiceCategoryItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  thumbnailMediaId?: string | null;
  thumbnailUrl?: string | null;
  iconName?: string | null;
  displayOrder: number;
  active: boolean;
  requiresQualification: boolean;
  minWorkmanshipDays: number;
  maxWorkmanshipDays: number;
  defaultWorkmanshipDays: number;
}

export interface AdminServiceCategoryItem extends ServiceCategoryItem {
  offeringCount: number;
  qualificationCount: number;
  referenced: boolean;
  createdAt: string;
  updatedAt: string;
}

export const CATEGORY_ICON_OPTIONS = [
  { value: "wind", label: "Máy lạnh / Thông gió (wind)" },
  { value: "wrench", label: "Sửa chữa kỹ thuật (wrench)" },
  { value: "zap", label: "Điện dân dụng (zap)" },
  { value: "droplets", label: "Ống nước / Lọc nước (droplets)" },
  { value: "refrigerator", label: "Thiết bị gia dụng (refrigerator)" },
  { value: "flame", label: "Máy nước nóng / Gas (flame)" },
  { value: "shield", label: "An toàn / Bảo trì (shield)" },
  { value: "sparkles", label: "Vệ sinh chuyên sâu (sparkles)" },
  { value: "settings", label: "Thiết bị thông minh (settings)" },
] as const;

/**
 * Historical/loading fallback for legacy service category codes when DB categories
 * are inactive or still loading. Do not use this to drive selectable UI lists.
 */
const HISTORICAL_CATEGORY_FALLBACK: Readonly<Record<string, string>> = {
  AC_CLEANING_MAINTENANCE: "Vệ sinh & Bảo dưỡng máy lạnh",
  AC_REPAIR_INSTALL: "Sửa chữa & Lắp đặt máy lạnh",
  ELECTRICAL_REPAIR: "Sửa chữa điện dân dụng",
  PLUMBING: "Sửa chữa ống nước & Thiết bị vệ sinh",
  APPLIANCE_REPAIR: "Sửa chữa thiết bị gia dụng",
  WATER_HEATER_GAS: "Máy nước nóng & Thiết bị gas",
  AC: "Máy lạnh",
  AIR_CONDITIONER: "Máy lạnh",
  ELECTRICAL: "Điện dân dụng",
  WATER_HEATER: "Bình nóng lạnh",
  REFRIGERATOR: "Tủ lạnh",
  FRIDGE: "Tủ lạnh",
  WASHING_MACHINE: "Máy giặt",
  WASHER: "Máy giặt",
  WATER_PURIFIER: "Máy lọc nước",
};

export function buildCategoryLookup(
  categories: readonly ServiceCategoryItem[] = []
): ReadonlyMap<string, ServiceCategoryItem> {
  const map = new Map<string, ServiceCategoryItem>();
  for (const cat of categories) {
    map.set(cat.code.trim().toUpperCase(), cat);
  }
  return map;
}

export function resolveCategoryMeta(
  code?: string | null,
  lookup?: ReadonlyMap<string, ServiceCategoryItem>
): ServiceCategoryItem | undefined {
  const raw = code?.trim() ?? "";
  if (!raw || !lookup) return undefined;
  return lookup.get(raw.toUpperCase());
}

export function resolveServiceCategoryName(
  code?: string | null,
  lookup?: ReadonlyMap<string, ServiceCategoryItem>
): string {
  const raw = code?.trim() ?? "";
  if (!raw) return "—";
  const upper = raw.toUpperCase();
  return lookup?.get(upper)?.name ?? HISTORICAL_CATEGORY_FALLBACK[upper] ?? raw;
}

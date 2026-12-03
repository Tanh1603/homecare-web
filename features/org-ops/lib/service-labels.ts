export const V01_SERVICE_CATEGORIES = [
  {
    code: "AC_CLEANING_MAINTENANCE",
    label: "Vệ sinh & Bảo dưỡng máy lạnh",
    minDays: 0,
    maxDays: 30,
    requiresQualification: false,
  },
  {
    code: "AC_REPAIR_INSTALL",
    label: "Sửa chữa & Lắp đặt máy lạnh",
    minDays: 7,
    maxDays: 90,
    requiresQualification: true,
  },
  {
    code: "ELECTRICAL_REPAIR",
    label: "Sửa chữa điện dân dụng",
    minDays: 7,
    maxDays: 90,
    requiresQualification: true,
  },
  {
    code: "PLUMBING",
    label: "Sửa chữa ống nước & Thiết bị vệ sinh",
    minDays: 7,
    maxDays: 90,
    requiresQualification: false,
  },
  {
    code: "APPLIANCE_REPAIR",
    label: "Sửa chữa thiết bị gia dụng",
    minDays: 7,
    maxDays: 90,
    requiresQualification: false,
  },
  {
    code: "WATER_HEATER_GAS",
    label: "Máy nước nóng & Thiết bị gas",
    minDays: 7,
    maxDays: 90,
    requiresQualification: true,
  },
] as const;

export const PURPOSE_LABELS: Readonly<Record<string, string>> = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Xử lý bảo hành",
};

export function getServiceCategoryMeta(code: string) {
  return V01_SERVICE_CATEGORIES.find((c) => c.code === code);
}

export function getServiceCategoryLabel(code: string): string {
  return getServiceCategoryMeta(code)?.label ?? code;
}

export function formatBookingServiceName(name: string): string {
  const category = /^([A-Z][A-Z0-9_]*)\s*\(([A-Z_]+)\)$/.exec(name);
  if (!category) return getServiceCategoryMeta(name)?.label ?? name;
  return (
    getServiceCategoryMeta(category[1])?.label ??
    PURPOSE_LABELS[category[2]] ??
    "Dịch vụ"
  );
}

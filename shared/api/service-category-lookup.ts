export type CategoryRiskLevel = "LOW" | "MEDIUM" | "HIGH";
export type CredentialTargetScope = "ORGANIZATION" | "TECHNICIAN";
export type CredentialStatus = "PENDING" | "VERIFIED" | "REJECTED" | "REVOKED";
export type EffectiveRequirementStatus =
  | "VERIFIED"
  | "PENDING"
  | "REJECTED"
  | "REVOKED"
  | "EXPIRED"
  | "MISSING"
  | "BLOCKED";

export interface CategoryRequirementItem {
  id: string;
  credentialTypeId: string;
  credentialTypeCode: string;
  credentialTypeName: string;
  targetScope: CredentialTargetScope;
  required: boolean;
  requiresExpiry: boolean;
  displayOrder: number;
}

export interface CredentialTypeItem {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  defaultTargetScope: CredentialTargetScope;
  defaultRequiresExpiry: boolean;
  active: boolean;
  linkedRequirementCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialDocumentSummary {
  id: string;
  mediaId?: string | null;
  objectKey?: string | null;
  bucket?: string | null;
  fileName?: string | null;
  contentType?: string | null;
  fileSize?: number | null;
}

export interface CredentialItem {
  id: string;
  ownerType: CredentialTargetScope;
  ownerId: string;
  credentialTypeId: string;
  credentialTypeCode: string;
  credentialTypeName: string;
  certificateNumber?: string | null;
  issuedBy?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  status: CredentialStatus;
  effectiveStatus: EffectiveRequirementStatus;
  rejectionReason?: string | null;
  verifiedBy?: string | null;
  verifiedAt?: string | null;
  requiredByCategoryCodes: string[];
  documents: CredentialDocumentSummary[];
  createdAt: string;
  updatedAt: string;
  deletable?: boolean;
}

export interface RequirementEligibilityItem {
  requirementId: string;
  credentialTypeId: string;
  credentialTypeCode: string;
  credentialTypeName: string;
  targetScope: CredentialTargetScope;
  required: boolean;
  requiresExpiry: boolean;
  effectiveStatus: EffectiveRequirementStatus;
  satisfied: boolean;
  statusReason: string;
  credentialId?: string | null;
  credentialStatus?: CredentialStatus | null;
  expiresAt?: string | null;
  rejectionReason?: string | null;
  documents: CredentialDocumentSummary[];
}

export interface CategoryEligibilityItem {
  categoryId: string;
  categoryCode: string;
  categoryName: string;
  riskLevel: CategoryRiskLevel;
  active: boolean;
  requiresQualification: boolean;
  eligible: boolean;
  blockingReason?: string | null;
  policyVersion?: number;
  requirements: RequirementEligibilityItem[];
}

export interface AdminTechnicianCredentialsGroup {
  technicianId: string;
  fullName: string;
  profileId: string;
  status: string;
  specialties: string[];
  credentials: CredentialItem[];
}

export interface CredentialHistoryItem {
  id: string;
  credentialId: string;
  eventType: string;
  status: CredentialStatus;
  certificateNumber?: string | null;
  issuedBy?: string | null;
  issuedAt?: string | null;
  expiresAt?: string | null;
  reason?: string | null;
  actorId?: string | null;
  documents: CredentialDocumentSummary[];
  occurredAt: string;
}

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
  riskLevel?: CategoryRiskLevel;
  minWorkmanshipDays: number;
  maxWorkmanshipDays: number;
  defaultWorkmanshipDays: number;
  policyVersion?: number;
  requirements?: CategoryRequirementItem[];
}

export interface AdminServiceCategoryItem extends ServiceCategoryItem {
  version?: number;
  offeringCount: number;
  qualificationCount: number;
  referenced: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ServiceCategoryFieldType =
  | "TEXT"
  | "NUMBER"
  | "BOOLEAN"
  | "SELECT"
  | "MULTI_SELECT";

export interface ServiceCategoryFieldOption {
  value: string;
  label: string;
}

export interface ServiceCategoryFieldItem {
  id: string;
  categoryId: string;
  code: string;
  label: string;
  helpText?: string | null;
  fieldType: ServiceCategoryFieldType;
  required: boolean;
  filterable: boolean;
  active: boolean;
  displayOrder: number;
  unit?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  maxLength?: number | null;
  options: ServiceCategoryFieldOption[];
  version?: number;
}

export interface OfferingAttributeDetail {
  code: string;
  label: string;
  fieldType: ServiceCategoryFieldType;
  value: unknown;
  displayValue: string;
  unit?: string | null;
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

export const RISK_LEVEL_LABELS: Readonly<Record<CategoryRiskLevel, string>> = {
  LOW: "Thấp",
  MEDIUM: "Trung bình",
  HIGH: "Cao",
};

export type CredentialStatusBadgeVariant =
  | "success"
  | "destructive"
  | "warning"
  | "outline";

export const CREDENTIAL_STATUS_META: Readonly<
  Record<
    EffectiveRequirementStatus,
    { label: string; badgeVariant: CredentialStatusBadgeVariant }
  >
> = {
  VERIFIED: { label: "Đã xác minh", badgeVariant: "success" },
  PENDING: { label: "Chờ duyệt", badgeVariant: "outline" },
  REJECTED: { label: "Từ chối", badgeVariant: "destructive" },
  REVOKED: { label: "Đã thu hồi", badgeVariant: "destructive" },
  EXPIRED: { label: "Hết hạn", badgeVariant: "destructive" },
  MISSING: { label: "Chưa nộp", badgeVariant: "warning" },
  BLOCKED: { label: "Chưa hỗ trợ (MVP-03.3)", badgeVariant: "outline" },
};

export function serializeCredentialDocuments(
  docs: readonly CredentialDocumentSummary[] | undefined,
  documentType: string,
  fallbackName: string
): string {
  if (!docs || docs.length === 0) return "";
  return JSON.stringify(
    docs.map((doc) => ({
      ...(doc.mediaId ? { mediaId: doc.mediaId } : {}),
      documentType,
      fileName: doc.fileName ?? fallbackName,
      objectKey: doc.objectKey ?? doc.mediaId ?? doc.id,
      bucket: doc.bucket ?? "private-docs",
      ...(doc.contentType ? { contentType: doc.contentType } : {}),
    }))
  );
}

export const CREDENTIAL_HISTORY_EVENT_LABELS: Readonly<Record<string, string>> = {
  SUBMITTED: "Nộp hồ sơ",
  RESUBMITTED: "Nộp lại / gia hạn",
  VERIFIED: "Đã duyệt",
  REJECTED: "Từ chối",
  REVOKED: "Thu hồi",
  EXPIRED: "Hết hạn",
};

export function formatCredentialDate(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString("vi-VN");
}

export function formatCredentialDateTime(iso?: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleString("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Ho_Chi_Minh",
  });
}

export interface CredentialExpiryNotice {
  severity: "warning" | "destructive";
  label: string;
  message: string;
}

export function getCredentialExpiryNotice(
  expiresAt: string | null | undefined,
  effectiveStatus: EffectiveRequirementStatus,
  now: Date = new Date()
): CredentialExpiryNotice | null {
  const formatted = formatCredentialDate(expiresAt);
  if (effectiveStatus === "EXPIRED") {
    return {
      severity: "destructive",
      label: "Đã hết hạn",
      message: formatted
        ? `Chứng chỉ đã hết hạn từ ${formatted}. Vui lòng nộp bản gia hạn mới.`
        : "Chứng chỉ đã hết hạn hoặc thiếu ngày hết hạn. Vui lòng cập nhật và nộp lại.",
    };
  }
  if (effectiveStatus !== "VERIFIED" || !expiresAt) {
    return null;
  }
  const expMs = new Date(expiresAt).getTime();
  if (Number.isNaN(expMs)) return null;
  const daysLeft = Math.ceil((expMs - now.getTime()) / 86_400_000);
  if (daysLeft <= 0 || daysLeft > 30) {
    return null;
  }
  return {
    severity: daysLeft <= 7 ? "destructive" : "warning",
    label: `Sắp hết hạn (còn ${daysLeft} ngày)`,
    message: `Chứng chỉ sẽ hết hạn vào ${formatted ?? "thời gian tới"} (còn ${daysLeft} ngày). Vui lòng nộp bản gia hạn sớm để tránh tạm ngưng dịch vụ.`,
  };
}

export function toDateInputValue(iso?: string | null): string {
  if (!iso) return "";
  return iso.slice(0, 10);
}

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
  categories: readonly ServiceCategoryItem[] | null | undefined = []
): ReadonlyMap<string, ServiceCategoryItem> {
  const map = new Map<string, ServiceCategoryItem>();
  if (!Array.isArray(categories)) return map;
  for (const cat of categories) {
    if (cat?.code) {
      map.set(cat.code.trim().toUpperCase(), cat);
    }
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

"use client";

import { useQuery } from "@tanstack/react-query";
import { requestGateway } from "@/shared/api/http-client";
import {
  type ServiceCategoryFieldItem,
  type ServiceCategoryItem,
} from "@/shared/api/service-category-lookup";

export {
  buildCategoryLookup,
  CATEGORY_ICON_OPTIONS,
  CREDENTIAL_HISTORY_EVENT_LABELS,
  CREDENTIAL_STATUS_META,
  formatCredentialDate,
  formatCredentialDateTime,
  getCredentialExpiryNotice,
  RISK_LEVEL_LABELS,
  resolveCategoryMeta,
  resolveServiceCategoryName,
  serializeCredentialDocuments,
  toDateInputValue,
  type AdminServiceCategoryItem,
  type AdminTechnicianCredentialsGroup,
  type CategoryRequirementItem,
  type CategoryRiskLevel,
  type CategoryEligibilityItem,
  type CredentialDocumentSummary,
  type CredentialExpiryNotice,
  type CredentialHistoryItem,
  type CredentialItem,
  type CredentialStatus,
  type CredentialStatusBadgeVariant,
  type CredentialTargetScope,
  type CredentialTypeItem,
  type EffectiveRequirementStatus,
  type OfferingAttributeDetail,
  type RequirementEligibilityItem,
  type ServiceCategoryFieldItem,
  type ServiceCategoryFieldOption,
  type ServiceCategoryFieldType,
  type ServiceCategoryItem,
} from "@/shared/api/service-category-lookup";

export const ACTIVE_SERVICE_CATEGORIES_QUERY_KEY = [
  "service-categories",
  "active",
] as const;

export const serviceCategoriesApi = {
  async listActive(): Promise<ServiceCategoryItem[]> {
    const items = await requestGateway<ServiceCategoryItem[]>({
      url: "/service-categories",
      method: "GET",
    });
    return Array.isArray(items) ? items : [];
  },

  async listFieldsByCode(code: string): Promise<ServiceCategoryFieldItem[]> {
    const items = await requestGateway<ServiceCategoryFieldItem[]>({
      url: `/service-categories/${encodeURIComponent(code.trim())}/fields`,
      method: "GET",
    });
    return Array.isArray(items) ? items : [];
  },
};

export function useActiveServiceCategories() {
  return useQuery({
    queryKey: ACTIVE_SERVICE_CATEGORIES_QUERY_KEY,
    queryFn: () => serviceCategoriesApi.listActive(),
    staleTime: 60_000,
  });
}

export function useCategoryFields(code?: string | null) {
  const trimmed = code?.trim() ?? "";
  return useQuery({
    queryKey: ["service-categories", trimmed.toUpperCase(), "fields"],
    queryFn: () => serviceCategoriesApi.listFieldsByCode(trimmed),
    enabled: Boolean(trimmed),
    staleTime: 30_000,
  });
}

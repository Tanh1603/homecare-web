"use client";

import { useQuery } from "@tanstack/react-query";
import { requestGateway } from "@/shared/api/http-client";
import {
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
  type RequirementEligibilityItem,
  type ServiceCategoryItem,
} from "@/shared/api/service-category-lookup";

export const ACTIVE_SERVICE_CATEGORIES_QUERY_KEY = [
  "service-categories",
  "active",
] as const;

export const serviceCategoriesApi = {
  async listActive(): Promise<ServiceCategoryItem[]> {
    return requestGateway<ServiceCategoryItem[]>({
      url: "/service-categories",
      method: "GET",
    });
  },
};

export function useActiveServiceCategories() {
  return useQuery({
    queryKey: ACTIVE_SERVICE_CATEGORIES_QUERY_KEY,
    queryFn: () => serviceCategoriesApi.listActive(),
    staleTime: 60_000,
  });
}

"use client";

import { useQuery } from "@tanstack/react-query";
import { requestGateway } from "@/shared/api/http-client";
import {
  buildCategoryLookup,
  CATEGORY_ICON_OPTIONS,
  resolveCategoryMeta,
  resolveServiceCategoryName,
  type AdminServiceCategoryItem,
  type ServiceCategoryItem,
} from "@/shared/api/service-category-lookup";

export {
  buildCategoryLookup,
  CATEGORY_ICON_OPTIONS,
  resolveCategoryMeta,
  resolveServiceCategoryName,
  type AdminServiceCategoryItem,
  type ServiceCategoryItem,
};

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

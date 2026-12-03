"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { adminHttpApi } from "@/features/admin/api/admin.http";
import { buildCategoryLookup } from "@/shared/api/service-categories";

export function useAdminCategoryLookup() {
  const query = useQuery({
    queryKey: ["admin", "service-categories", "lookup"],
    queryFn: () => adminHttpApi.listServiceCategories({ page: 1, size: 100 }),
    staleTime: 60_000,
  });

  return React.useMemo(
    () => buildCategoryLookup(query.data?.items),
    [query.data?.items]
  );
}

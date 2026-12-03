import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";
import type { PageResponse } from "@/shared/api/api-envelope";
import type { AdminServiceCategoryItem } from "@/shared/api/service-category-lookup";
import type { CategoryQualificationItem } from "@/features/org-ops/api/org-ops.http";
import type { AdminUserItem } from "./admin.adapter";

export interface SaveServiceCategoryPayload {
  code?: string;
  name: string;
  description?: string | null;
  thumbnailMediaId?: string | null;
  thumbnailUrl?: string | null;
  clearThumbnail?: boolean;
  iconName?: string | null;
  displayOrder: number;
  active?: boolean;
  requiresQualification: boolean;
  minWorkmanshipDays: number;
  maxWorkmanshipDays: number;
  defaultWorkmanshipDays: number;
}

export interface UserStatusResult {
  id: string;
  status: AdminUserItem["status"];
}

export const adminHttpApi = {
  async suspendUser(
    userId: string,
    reason: string
  ): Promise<UserStatusResult> {
    return requestGateway<UserStatusResult>({
      url: `/admin/users/${encodeURIComponent(userId)}/status`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: {
        status: "SUSPENDED",
        reason: reason.trim(),
      },
    });
  },

  async reactivateUser(userId: string): Promise<UserStatusResult> {
    return requestGateway<UserStatusResult>({
      url: `/admin/users/${encodeURIComponent(userId)}/status`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: { status: "ACTIVE" },
    });
  },

  async adminListProviderQualifications(
    organizationId: string
  ): Promise<CategoryQualificationItem[]> {
    return requestGateway<CategoryQualificationItem[]>({
      url: `/admin/providers/${encodeURIComponent(organizationId)}/qualifications`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async adminVerifyProviderQualification(
    organizationId: string,
    category: string,
    payload: {
      decision: "VERIFIED" | "REJECTED" | "REVOKED";
      reason?: string;
    }
  ): Promise<CategoryQualificationItem> {
    return requestGateway<CategoryQualificationItem>({
      url: `/admin/providers/${encodeURIComponent(organizationId)}/qualifications/${encodeURIComponent(category)}/verify`,
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
      data: {
        decision: payload.decision,
        reason: payload.reason?.trim() || undefined,
      },
    });
  },

  async listServiceCategories(params?: {
    q?: string;
    active?: boolean;
    page?: number;
    size?: number;
  }): Promise<PageResponse<AdminServiceCategoryItem>> {
    const query = new URLSearchParams({
      page: String(params?.page ?? 1),
      size: String(params?.size ?? 20),
    });
    if (params?.q?.trim()) query.set("q", params.q.trim());
    if (typeof params?.active === "boolean") {
      query.set("active", String(params.active));
    }
    return requestGateway<PageResponse<AdminServiceCategoryItem>>({
      url: `/admin/service-categories?${query.toString()}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async createServiceCategory(
    payload: SaveServiceCategoryPayload & { code: string }
  ): Promise<AdminServiceCategoryItem> {
    return requestGateway<AdminServiceCategoryItem>({
      url: "/admin/service-categories",
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
      data: payload,
    });
  },

  async updateServiceCategory(
    id: string,
    payload: Omit<SaveServiceCategoryPayload, "code" | "active">
  ): Promise<AdminServiceCategoryItem> {
    return requestGateway<AdminServiceCategoryItem>({
      url: `/admin/service-categories/${encodeURIComponent(id)}`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: payload,
    });
  },

  async updateServiceCategoryStatus(
    id: string,
    active: boolean
  ): Promise<AdminServiceCategoryItem> {
    return requestGateway<AdminServiceCategoryItem>({
      url: `/admin/service-categories/${encodeURIComponent(id)}/status`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: { active },
    });
  },
};

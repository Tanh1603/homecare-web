import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";
import type { PageResponse } from "@/shared/api/api-envelope";
import type {
  AdminServiceCategoryItem,
  AdminTechnicianCredentialsGroup,
  CategoryEligibilityItem,
  CategoryRiskLevel,
  CredentialHistoryItem,
  CredentialItem,
  CredentialStatus,
  CredentialTargetScope,
  CredentialTypeItem,
  ServiceCategoryFieldItem,
  ServiceCategoryFieldOption,
  ServiceCategoryFieldType,
} from "@/shared/api/service-category-lookup";

export interface SaveCategoryFieldPayload {
  code?: string;
  label: string;
  helpText?: string | null;
  fieldType?: ServiceCategoryFieldType;
  required: boolean;
  filterable: boolean;
  active?: boolean;
  displayOrder?: number;
  unit?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  maxLength?: number | null;
  options?: ServiceCategoryFieldOption[];
  version?: number;
}
import type { AdminUserItem } from "./admin.adapter";

export interface CategoryRequirementPayload {
  credentialTypeId: string;
  targetScope: CredentialTargetScope;
  required: boolean;
  requiresExpiry: boolean;
  displayOrder?: number;
}

export interface SaveCredentialTypePayload {
  code?: string;
  name: string;
  description?: string | null;
  defaultTargetScope?: CredentialTargetScope;
  defaultRequiresExpiry?: boolean;
  active?: boolean;
}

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
  requiresQualification?: boolean;
  riskLevel?: CategoryRiskLevel;
  requirements?: CategoryRequirementPayload[];
  minWorkmanshipDays: number;
  maxWorkmanshipDays: number;
  defaultWorkmanshipDays: number;
  version?: number;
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

  async adminListProviderCredentials(
    organizationId: string
  ): Promise<CredentialItem[]> {
    return requestGateway<CredentialItem[]>({
      url: `/admin/providers/${encodeURIComponent(organizationId)}/credentials`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async adminListProviderTechnicianCredentials(
    organizationId: string
  ): Promise<AdminTechnicianCredentialsGroup[]> {
    return requestGateway<AdminTechnicianCredentialsGroup[]>({
      url: `/admin/providers/${encodeURIComponent(organizationId)}/technician-credentials`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async adminListProviderEligibility(
    organizationId: string,
    category?: string
  ): Promise<CategoryEligibilityItem[]> {
    const query = category?.trim()
      ? `?category=${encodeURIComponent(category.trim())}`
      : "";
    return requestGateway<CategoryEligibilityItem[]>({
      url: `/admin/providers/${encodeURIComponent(organizationId)}/eligibility${query}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async adminVerifyCredential(
    credentialId: string,
    payload: {
      decision: Exclude<CredentialStatus, "PENDING">;
      reason?: string;
    }
  ): Promise<CredentialItem> {
    return requestGateway<CredentialItem>({
      url: `/admin/credentials/${encodeURIComponent(credentialId)}/verify`,
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
      data: {
        decision: payload.decision,
        reason: payload.reason?.trim() || undefined,
      },
    });
  },

  async adminListCredentialHistory(
    credentialId: string
  ): Promise<CredentialHistoryItem[]> {
    return requestGateway<CredentialHistoryItem[]>({
      url: `/admin/credentials/${encodeURIComponent(credentialId)}/history`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async listCredentialTypes(params?: {
    q?: string;
    active?: boolean;
  }): Promise<CredentialTypeItem[]> {
    const query = new URLSearchParams();
    if (params?.q?.trim()) query.set("q", params.q.trim());
    if (typeof params?.active === "boolean") {
      query.set("active", String(params.active));
    }
    const suffix = query.toString() ? `?${query.toString()}` : "";
    return requestGateway<CredentialTypeItem[]>({
      url: `/admin/credential-types${suffix}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  async createCredentialType(
    payload: SaveCredentialTypePayload & { code: string }
  ): Promise<CredentialTypeItem> {
    return requestGateway<CredentialTypeItem>({
      url: "/admin/credential-types",
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
      data: payload,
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
    active: boolean,
    version?: number
  ): Promise<AdminServiceCategoryItem> {
    return requestGateway<AdminServiceCategoryItem>({
      url: `/admin/service-categories/${encodeURIComponent(id)}/status`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: {
        active,
        ...(typeof version === "number" ? { version } : {}),
      },
    });
  },

  async listCategoryFields(categoryId: string): Promise<ServiceCategoryFieldItem[]> {
    const res = await requestGateway<ServiceCategoryFieldItem[]>({
      url: `/admin/service-categories/${encodeURIComponent(categoryId)}/fields`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
    return Array.isArray(res) ? res : [];
  },

  async createCategoryField(
    categoryId: string,
    payload: SaveCategoryFieldPayload & { code: string; fieldType: ServiceCategoryFieldType }
  ): Promise<ServiceCategoryFieldItem> {
    return requestGateway<ServiceCategoryFieldItem>({
      url: `/admin/service-categories/${encodeURIComponent(categoryId)}/fields`,
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
      data: payload,
    });
  },

  async updateCategoryField(
    categoryId: string,
    fieldId: string,
    payload: Omit<SaveCategoryFieldPayload, "code" | "fieldType">
  ): Promise<ServiceCategoryFieldItem> {
    return requestGateway<ServiceCategoryFieldItem>({
      url: `/admin/service-categories/${encodeURIComponent(categoryId)}/fields/${encodeURIComponent(fieldId)}`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: payload,
    });
  },

  async updateCategoryFieldStatus(
    categoryId: string,
    fieldId: string,
    active: boolean,
    version?: number
  ): Promise<ServiceCategoryFieldItem> {
    return requestGateway<ServiceCategoryFieldItem>({
      url: `/admin/service-categories/${encodeURIComponent(categoryId)}/fields/${encodeURIComponent(fieldId)}/status`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
      data: { active, ...(typeof version === "number" ? { version } : {}) },
    });
  },

  async reorderCategoryFields(
    categoryId: string,
    fieldIds: string[]
  ): Promise<ServiceCategoryFieldItem[]> {
    return requestGateway<ServiceCategoryFieldItem[]>({
      url: `/admin/service-categories/${encodeURIComponent(categoryId)}/fields/reorder`,
      method: "PUT",
      headers: gatewayHeaders({ personal: true }),
      data: { fieldIds },
    });
  },
};

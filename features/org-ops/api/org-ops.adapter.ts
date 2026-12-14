import {
  extractPageItems,
  extractPaginationMeta,
  GatewayApiError,
  type PageResponse,
} from "@/shared/api/api-envelope";
import { gatewayFetch } from "@/shared/api/gateway-client";
import {
  buildCategoryLookup,
  type OfferingAttributeDetail,
  type ServiceCategoryItem,
} from "@/shared/api/service-category-lookup";
import {
  buildOperationCases,
  collectOperationPages,
  paginateOperationCases,
  type OperationCase,
  type OperationCaseFilters,
} from "../lib/operation-cases";
import type { AddressSnapshotDto } from "@/features/org-ops/api/org-ops.http";

export interface OrgBookingItem {
  id: string;
  customerName: string;
  serviceName: string;
  technicianId?: string | null;
  technicianName: string | null;
  scheduledAt: string | null;
  scheduledEnd?: string | null;
  createdAt?: string;
  address?: string;
  addressSnapshot?: AddressSnapshotDto | null;
  totalAmount: number;
  status: string;
  allocationStatus?: string;
  purpose?: "REPAIR" | "INSTALLATION" | string;
  productReady?: boolean;
  issueMediaIds?: string[];
  rescheduleCount?: number;
  pendingRescheduleStart?: string | null;
  pendingRescheduleEnd?: string | null;
  pendingRescheduleBy?: string | null;
  pendingRescheduleReason?: string | null;
  version?: number;
  receivedAt?: string | null;
  receivedCondition?: string | null;
  inspectionNote?: string | null;
  refundAmount?: number | null;
  refundReference?: string | null;
  refundStatus?: string | null;
  refundMethod?: string | null;
  claimVersion?: number | null;
  claimedByProfileId?: string | null;
  claimedAt?: string | null;
  claimExpiresAt?: string | null;
  proofMediaId?: string | null;
  proofObjectKey?: string | null;
  completedAt?: string | null;
}

export interface CommerceCapabilities {
  codEnabled: boolean;
  manualRefundClaimEnabled: boolean;
}

export interface OrgOrderLineItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  deliveredQuantity: number;
  deliveredUnitKeys?: string[];
  unitPrice: number;
  lineTotal: number;
  fulfillmentStatus: string;
}

export interface OrgOrderItem {
  id: string;
  buyerName: string;
  productName: string;
  quantity: number;
  totalAmount: number;
  status: string;
  paymentStatus?: string;
  paymentMethod?: string;
  dispatchedAt?: string | null;
  codCollectedAmount?: number | null;
  codCollectedAt?: string | null;
  deliveryFailureReason?: string | null;
  deliveryFailureCondition?: string | null;
  shippingAddress?: string;
  shippingAddressSnapshot?: AddressSnapshotDto | null;
  warrantyActivated: boolean;
  version?: number;
  lines: OrgOrderLineItem[];
}

export interface OrgTechnicianItem {
  id: string;
  profileId: string;
  fullName: string;
  phone: string;
  specialties: string[];
  specialty: string;
  experienceYears?: number;
  rating: number;
  activeAllocations?: number;
  status: string;
}

export interface OrgWarrantyItem {
  id: string;
  deviceOrPart: string;
  customerName: string;
  providerName?: string;
  coverageSummary?: string;
  notes?: string;
  startsOn?: string;
  expiresAt: string;
  status: string;
  source?: string;
  manufacturerRegistrationStatus?: string | null;
  triggerEvidenceRef?: string | null;
}

export interface OrgServiceCoverageArea {
  locationCode: string;
  level: "PROVINCE" | "WARD";
  active?: boolean;
}

export type OfferingPublicationStatus = "DRAFT" | "PUBLISHED" | "INACTIVE";

export type OfferingCompatibilityMode =
  | "NOT_APPLICABLE"
  | "ALL_OF_SUPPORTED_TYPES"
  | "RESTRICTED";

export interface OfferingDeviceAttributeRule {
  specKey: string;
  linkedFieldCode?: string | null;
  minLinkedFieldCode?: string | null;
  maxLinkedFieldCode?: string | null;
  comparator?: string | null;
  minValue?: number | null;
  maxValue?: number | null;
  allowedValues?: string[] | null;
  requiredBoolean?: boolean | null;
}

export interface OfferingDeviceCompatibilitySpec {
  supportedDeviceTypes: string[];
  supportedBrands: string[];
  attributeRules: OfferingDeviceAttributeRule[];
}

export interface OfferingMediaItem {
  mediaId: string;
  url?: string | null;
  displayOrder: number;
}

export interface OfferingPublishReadiness {
  offeringId: string;
  publicationStatus: OfferingPublicationStatus;
  readyToPublish: boolean;
  blockingReasons: string[];
}

export interface OrgServiceItem {
  id: string;
  providerId: string;
  providerName: string;
  name: string;
  category: string;
  description?: string;
  shortDescription?: string | null;
  includedWork?: string | null;
  excludedWork?: string | null;
  preparationNotes?: string | null;
  thumbnailMediaId?: string | null;
  thumbnailUrl?: string | null;
  galleryMedia?: OfferingMediaItem[];
  publicationStatus?: OfferingPublicationStatus;
  attributes?: Record<string, unknown>;
  attributeDetails?: OfferingAttributeDetail[];
  compatibilityMode?: OfferingCompatibilityMode;
  deviceCompatibility?: OfferingDeviceCompatibilitySpec;
  basePrice: number;
  priceType?: "FIXED" | "QUOTE_REQUIRED";
  inspectionFee?: number | null;
  inspectionFeePolicy?: "NO_FEE" | "CREDIT_FULL" | "NON_CREDITABLE" | null;
  workmanshipDurationDays?: number;
  priceVersion?: number;
  coverageAreas?: OrgServiceCoverageArea[];
  estimatedDurationMinutes: number;
  active: boolean;
  status: string;
}

export interface OrgServiceRequestItem {
  id: string;
  requesterProfileId: string;
  requesterName?: string | null;
  requestType: "PAID_REPAIR" | "WARRANTY_CLAIM" | "MARKETPLACE" | string;
  serviceCategory: string;
  serviceOfferingId?: string | null;
  priceType: "FIXED" | "QUOTE_REQUIRED" | string;
  agreedFixedPrice?: number | null;
  payments?: { expected: number; collected: number; refunded: number; outstanding: number } | null;
  requiresOnsiteSurvey: boolean;
  inspectionFee: number;
  inspectionFeePolicy?: "NO_FEE" | "CREDIT_FULL" | "NON_CREDITABLE" | string | null;
  inspectionFeeWarningFlag?: boolean;
  fallbackCount?: number;
  deviceId?: string | null;
  warrantyId?: string | null;
  warrantyStatus?: string | null;
  assignedProviderId?: string | null;
  fallbackReason?: string | null;
  diagnosticBookingId?: string | null;
  repairBookingId?: string | null;
  acceptedQuotationId?: string | null;
  issueDescription?: string | null;
  issueMediaIds?: string[];
  preferredStart: string;
  address: string;
  formattedAddress?: string | null;
  status: string;
  createdAt: string;
}

export type DeviceEligibility = "NONE" | "OPTIONAL" | "REQUIRED";
export type WarrantyStartTrigger =
  | "DELIVERY_DATE"
  | "INSTALLATION_COMPLETED"
  | "CUSTOMER_ACTIVATION";

export interface OrgProductItem {
  id: string;
  merchantId: string;
  merchantName: string;
  sku: string;
  name: string;
  category: string;
  brand?: string;
  productType?: string;
  warrantyMonths?: number;
  returnWindowDays?: number;
  description?: string;
  imageUrl?: string | null;
  imageMediaId?: string | null;
  unitPrice: number;
  availableQty: number;
  reservedQty: number;
  status: string;
  model?: string | null;
  deviceEligibility?: DeviceEligibility | string;
  warrantyStartTrigger?: WarrantyStartTrigger | string;
  installable?: boolean;
  defaultInstallCategory?: string | null;
}

export interface OrgReturnItem {
  id: string;
  orderId: string;
  orderLineId: string;
  productId: string;
  productName: string;
  buyerName: string;
  returnType: string;
  quantity: number;
  reason: string;
  status: string;
  resolutionNote?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
  version?: number;
  receivedAt?: string | null;
  receivedCondition?: string | null;
  inspectionNote?: string | null;
  refundAmount?: number | null;
  refundReference?: string | null;
  refundStatus?: string | null;
  refundMethod?: string | null;
  claimVersion?: number | null;
  claimedByProfileId?: string | null;
  claimedAt?: string | null;
  claimExpiresAt?: string | null;
  proofMediaId?: string | null;
  proofObjectKey?: string | null;
  completedAt?: string | null;
}

interface BackendBooking {
  id: string;
  requesterProfileId: string;
  requesterName?: string | null;
  serviceName: string;
  assignedTechnicianId?: string | null;
  assignedTechnicianName: string | null;
  preferredStart: string | null;
  preferredEnd?: string | null;
  createdAt: string;
  address: string;
  addressSnapshot?: AddressSnapshotDto | null;
  quotedPrice: number;
  status: string;
  allocationStatus?: string;
  purpose?: string;
  productReady?: boolean;
  rescheduleCount?: number;
  pendingRescheduleStart?: string | null;
  pendingRescheduleEnd?: string | null;
  pendingRescheduleBy?: string | null;
  pendingRescheduleReason?: string | null;
  version?: number;
  receivedAt?: string | null;
  receivedCondition?: string | null;
  inspectionNote?: string | null;
  refundAmount?: number | null;
  refundReference?: string | null;
  refundStatus?: string | null;
  refundMethod?: string | null;
  claimVersion?: number | null;
  claimedByProfileId?: string | null;
  claimedAt?: string | null;
  claimExpiresAt?: string | null;
  proofMediaId?: string | null;
  proofObjectKey?: string | null;
  completedAt?: string | null;
}

export interface CommerceCapabilities {
  codEnabled: boolean;
  manualRefundClaimEnabled: boolean;
}

interface BackendOrderLine {
  id?: string;
  productId?: string;
  productName: string;
  quantity: number;
  deliveredQuantity?: number;
  deliveredUnitKeys?: string[];
  unitPrice?: number;
  lineTotal?: number;
  fulfillmentStatus: string;
}

interface BackendOrder {
  id: string;
  buyerProfileId: string;
  buyerName?: string | null;
  shippingAddress?: string;
  shippingAddressSnapshot?: AddressSnapshotDto | null;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  paymentMethod?: string;
  dispatchedAt?: string | null;
  codCollectedAmount?: number | null;
  codCollectedAt?: string | null;
  deliveryFailureReason?: string | null;
  deliveryFailureCondition?: string | null;
  version?: number;
  lines?: BackendOrderLine[];
}

interface BackendTechnician {
  id: string;
  profileId: string;
  fullName: string;
  specialties?: string[];
  experienceYears: number;
  ratingAvg: number;
  activeAllocations: number;
  status: string;
}

function mapTechnician(t: BackendTechnician): OrgTechnicianItem {
  return {
    id: t.id,
    profileId: t.profileId,
    fullName: t.fullName,
    phone: t.profileId,
    specialties: t.specialties ?? [],
    specialty: t.specialties?.join(", ") || "Kỹ thuật đa năng",
    experienceYears: t.experienceYears,
    rating: t.ratingAvg ?? 0,
    activeAllocations: t.activeAllocations,
    status: t.status,
  };
}

interface BackendWarranty {
  id: string;
  ownerName?: string | null;
  providerName: string;
  source?: string;
  notes?: string;
  coverageSummary?: string;
  startsOn: string;
  endsOn: string;
  status: string;
  manufacturerRegistrationStatus?: string | null;
  triggerEvidenceRef?: string | null;
}

type BackendServiceOffering = Omit<OrgServiceItem, "status">;

interface BackendProduct {
  id: string;
  merchantId: string;
  merchantName: string;
  sku: string;
  name: string;
  category: string;
  brand?: string;
  productType?: string;
  warrantyMonths?: number;
  returnWindowDays?: number;
  description?: string;
  imageUrl?: string | null;
  imageMediaId?: string | null;
  unitPrice: number;
  availableQty: number;
  reservedQty?: number;
  status: string;
  model?: string | null;
  deviceEligibility?: DeviceEligibility | string;
  warrantyStartTrigger?: WarrantyStartTrigger | string;
  installable?: boolean;
  defaultInstallCategory?: string | null;
}

interface BackendOrderReturn {
  id: string;
  orderId: string;
  orderLineId: string;
  productId: string;
  productName: string;
  buyerProfileId: string;
  buyerName?: string | null;
  returnType: string;
  quantity: number;
  reason: string;
  status: string;
  resolutionNote?: string | null;
  createdAt: string;
  resolvedAt?: string | null;
  version?: number;
  receivedAt?: string | null;
  receivedCondition?: string | null;
  inspectionNote?: string | null;
  refundAmount?: number | null;
  refundReference?: string | null;
  refundStatus?: string | null;
  refundMethod?: string | null;
  claimVersion?: number | null;
  claimedByProfileId?: string | null;
  claimedAt?: string | null;
  claimExpiresAt?: string | null;
  proofMediaId?: string | null;
  proofObjectKey?: string | null;
  completedAt?: string | null;
}

export function mapBooking(b: BackendBooking): OrgBookingItem {
  return {
    id: b.id,
    customerName: b.requesterName?.trim() || "Chưa có tên khách hàng",
    serviceName: b.serviceName,
    technicianId: b.assignedTechnicianId ?? null,
    technicianName: b.assignedTechnicianName ?? null,
    scheduledAt: b.preferredStart,
    scheduledEnd: b.preferredEnd,
    createdAt: b.createdAt,
    address: b.address,
    addressSnapshot: b.addressSnapshot ?? null,
    totalAmount: b.quotedPrice ?? 0,
    status: b.status,
    allocationStatus: b.allocationStatus,
    purpose: b.purpose,
    productReady: b.productReady,
    rescheduleCount: b.rescheduleCount,
    pendingRescheduleStart: b.pendingRescheduleStart ?? null,
    pendingRescheduleEnd: b.pendingRescheduleEnd ?? null,
    pendingRescheduleBy: b.pendingRescheduleBy ?? null,
    pendingRescheduleReason: b.pendingRescheduleReason ?? null,
    version: b.version,
  };
}

export function mapOrder(o: BackendOrder): OrgOrderItem {
  const rawLines = o.lines ?? [];
  const productName =
    rawLines.map((l) => l.productName).filter(Boolean).join(", ") ||
    "Đơn hàng linh kiện";
  const quantity = rawLines.reduce((sum, l) => sum + (l.quantity || 0), 0);
  const warrantyActivated =
    o.status === "DELIVERED" ||
    o.status === "PARTIALLY_DELIVERED" ||
    rawLines.some(
      (l) =>
        l.fulfillmentStatus === "DELIVERED" ||
        l.fulfillmentStatus === "PARTIALLY_DELIVERED"
    );
  return {
    id: o.id,
    buyerName: o.buyerName?.trim() || o.buyerProfileId,
    productName,
    quantity,
    totalAmount: o.totalAmount ?? 0,
    status: o.status,
    paymentStatus: o.paymentStatus,
    paymentMethod: o.paymentMethod ?? "VNPAY",
    dispatchedAt: o.dispatchedAt ?? null,
    codCollectedAmount: o.codCollectedAmount ?? null,
    codCollectedAt: o.codCollectedAt ?? null,
    deliveryFailureReason: o.deliveryFailureReason ?? null,
    deliveryFailureCondition: o.deliveryFailureCondition ?? null,
    shippingAddress: o.shippingAddress,
    shippingAddressSnapshot: o.shippingAddressSnapshot ?? null,
    warrantyActivated,
    version: o.version,
    lines: rawLines.map((l, idx) => ({
      id: l.id ?? String(idx),
      productId: l.productId ?? "",
      productName: l.productName,
      quantity: l.quantity,
      deliveredQuantity:
        typeof l.deliveredQuantity === "number"
          ? l.deliveredQuantity
          : l.fulfillmentStatus === "DELIVERED"
            ? l.quantity
            : 0,
      deliveredUnitKeys: l.deliveredUnitKeys ?? [],
      unitPrice: l.unitPrice ?? 0,
      lineTotal: l.lineTotal ?? 0,
      fulfillmentStatus: l.fulfillmentStatus,
    })),
  };
}

export type OperationCaseLookupResult =
  | { status: "found"; serviceCase: OperationCase }
  | { status: "not_found" }
  | { status: "forbidden" };

export const orgOpsApi = {
  async listOperationCases(organizationId: string, filters: OperationCaseFilters) {
    // ponytail: O(n) organization history per load; use a backend paged case query when measured volume warrants it.
    const [requests, bookings] = await Promise.all([
      collectOperationPages(page => this.listServiceRequestsPage(organizationId,page,100)),
      collectOperationPages(page => this.listBookingsPage(organizationId,page,100)),
    ]);
    const cases = buildOperationCases(requests,bookings);
    return { ...paginateOperationCases(cases,filters), cases };
  },
  async getBooking(organizationId: string, bookingId: string): Promise<OrgBookingItem> {
    const data = await gatewayFetch<BackendBooking>(
      `/bookings/${encodeURIComponent(bookingId)}`,
      { organizationId }
    );
    return mapBooking(data);
  },
  async getOperationCase(
    organizationId: string,
    rawCaseKey: string
  ): Promise<OperationCaseLookupResult> {
    const trimmed = rawCaseKey.trim();
    if (!trimmed) return { status: "not_found" };
    const normalized =
      trimmed.startsWith("request:") || trimmed.startsWith("booking:")
        ? trimmed
        : `request:${trimmed}`;

    try {
      if (normalized.startsWith("request:")) {
        const requestId = normalized.slice(8);
        const request = await this.getServiceRequest(organizationId, requestId);
        const linkedIds = [
          ...new Set(
            [request.diagnosticBookingId, request.repairBookingId].filter(
              (id): id is string => Boolean(id)
            )
          ),
        ];
        const bookings = (
          await Promise.all(
            linkedIds.map(async (id) => {
              try {
                return await this.getBooking(organizationId, id);
              } catch (err) {
                if (err instanceof GatewayApiError && err.status === 404) {
                  return null;
                }
                throw err;
              }
            })
          )
        ).filter((item): item is OrgBookingItem => item !== null);
        const serviceCase = buildOperationCases([request], bookings)[0];
        return serviceCase ? { status: "found", serviceCase } : { status: "not_found" };
      }

      const bookingId = normalized.slice(8);
      const booking = await this.getBooking(organizationId, bookingId);
      let matchedRequest: OrgServiceRequestItem | null = null;
      const firstPage = await this.listServiceRequestsPage(organizationId, 1, 100);
      matchedRequest =
        firstPage.items.find(
          (r) => r.diagnosticBookingId === bookingId || r.repairBookingId === bookingId
        ) ?? null;
      for (
        let page = 2;
        !matchedRequest && page <= firstPage.pagination.totalPages;
        page++
      ) {
        const nextPage = await this.listServiceRequestsPage(organizationId, page, 100);
        matchedRequest =
          nextPage.items.find(
            (r) => r.diagnosticBookingId === bookingId || r.repairBookingId === bookingId
          ) ?? null;
      }

      if (matchedRequest) {
        const siblingId =
          matchedRequest.diagnosticBookingId === bookingId
            ? matchedRequest.repairBookingId
            : matchedRequest.diagnosticBookingId;
        const bookings = [booking];
        if (siblingId) {
          try {
            bookings.push(await this.getBooking(organizationId, siblingId));
          } catch (err) {
            if (!(err instanceof GatewayApiError && err.status === 404)) throw err;
          }
        }
        const serviceCase = buildOperationCases([matchedRequest], bookings)[0];
        return serviceCase ? { status: "found", serviceCase } : { status: "not_found" };
      }

      const serviceCase = buildOperationCases([], [booking])[0];
      return serviceCase ? { status: "found", serviceCase } : { status: "not_found" };
    } catch (err) {
      if (err instanceof GatewayApiError) {
        if (err.status === 404) return { status: "not_found" };
        if (err.status === 403) return { status: "forbidden" };
      }
      throw err;
    }
  },
  async listServiceRequestsPage(
    organizationId: string,
    page = 1,
    size = 20
  ): Promise<PageResponse<OrgServiceRequestItem>> {
    const data = await gatewayFetch<
      PageResponse<OrgServiceRequestItem> | OrgServiceRequestItem[]
    >(`/service-requests?page=${page}&size=${size}`, { organizationId });
    return {
      items: extractPageItems(data),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async getServiceRequest(
    organizationId: string,
    requestId: string
  ): Promise<OrgServiceRequestItem> {
    return gatewayFetch<OrgServiceRequestItem>(
      `/service-requests/${encodeURIComponent(requestId)}`,
      { organizationId }
    );
  },

  async listBookings(organizationId: string): Promise<OrgBookingItem[]> {
    return (await this.listBookingsPage(organizationId, 1, 100)).items;
  },

  async listBookingsPage(
    organizationId: string,
    page = 1,
    size = 20,
    filters: { status?: string; purpose?: string; historical?: boolean } = {}
  ): Promise<PageResponse<OrgBookingItem>> {
    const params = new URLSearchParams({ page: String(page), size: String(size) });
    if (filters.status) params.set("status", filters.status);
    if (filters.purpose) params.set("purpose", filters.purpose);
    if (filters.historical != null) params.set("historical", String(filters.historical));
    const data = await gatewayFetch<
      PageResponse<BackendBooking> | BackendBooking[]
    >(`/bookings?${params.toString()}`, { organizationId });
    return {
      items: extractPageItems(data).map(mapBooking),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async listOrders(organizationId: string): Promise<OrgOrderItem[]> {
    return (await this.listOrdersPage(organizationId, 1, 100)).items;
  },

  async listOrdersPage(
    organizationId: string,
    page = 1,
    size = 20
  ): Promise<PageResponse<OrgOrderItem>> {
    const data = await gatewayFetch<
      PageResponse<BackendOrder> | BackendOrder[]
    >(
      `/orders?organizationId=${encodeURIComponent(organizationId)}&page=${page}&size=${size}`,
      { organizationId }
    );
    return {
      items: extractPageItems(data).map(mapOrder),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async listTechnicians(organizationId: string): Promise<OrgTechnicianItem[]> {
    return (await this.listTechniciansPage(organizationId, 1, 100)).items;
  },

  async listTechniciansPage(
    organizationId: string,
    page = 1,
    size = 20,
    includeInactive = true
  ): Promise<PageResponse<OrgTechnicianItem>> {
    const isAll = !organizationId || organizationId === "all";
    const query = new URLSearchParams({
      page: String(page),
      size: String(size),
    });
    if (!isAll) query.set("providerId", organizationId);
    if (includeInactive) query.set("includeInactive", "true");
    const data = await gatewayFetch<
      PageResponse<BackendTechnician> | BackendTechnician[]
    >(
      `/technicians?${query.toString()}`,
      isAll ? { organizationId: null, scope: "personal" } : { organizationId }
    );
    return {
      items: extractPageItems(data).map(mapTechnician),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async findTechnicianById(
    organizationId: string,
    technicianId: string
  ): Promise<OrgTechnicianItem | null> {
    const firstPage = await this.listTechniciansPage(organizationId, 1, 100, true);
    const firstMatch = firstPage.items.find((technician) => technician.id === technicianId);
    if (firstMatch) return firstMatch;

    for (let page = 2; page <= firstPage.pagination.totalPages; page += 1) {
      const result = await this.listTechniciansPage(organizationId, page, 100, true);
      const match = result.items.find((technician) => technician.id === technicianId);
      if (match) return match;
    }
    return null;
  },

  async listWarranties(organizationId: string): Promise<OrgWarrantyItem[]> {
    return (await this.listWarrantiesPage(organizationId, 1, 100)).items;
  },

  async listWarrantiesPage(
    organizationId: string,
    page = 1,
    size = 20
  ): Promise<PageResponse<OrgWarrantyItem>> {
    const data = await gatewayFetch<
      PageResponse<BackendWarranty> | BackendWarranty[]
    >(
      `/warranties?organizationId=${encodeURIComponent(organizationId)}&page=${page}&size=${size}`,
      { organizationId }
    );
    return {
      items: extractPageItems(data).map((w) => ({
        id: w.id,
        deviceOrPart: w.notes || w.coverageSummary || w.providerName,
        customerName:
          w.ownerName?.trim() ||
          (w.source === "ORDER_AUTO_ACTIVATED"
            ? "Tự động từ đơn hàng"
            : w.source || "Thủ công"),
        providerName: w.providerName,
        coverageSummary: w.coverageSummary,
        notes: w.notes,
        startsOn: w.startsOn,
        expiresAt: w.endsOn,
        status: w.status,
        source: w.source,
        manufacturerRegistrationStatus: w.manufacturerRegistrationStatus,
        triggerEvidenceRef: w.triggerEvidenceRef,
      })),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async listServicesPage(
    organizationId: string,
    page = 1,
    size = 20
  ): Promise<PageResponse<OrgServiceItem>> {
    const data = await gatewayFetch<
      PageResponse<BackendServiceOffering> | BackendServiceOffering[]
    >(
      `/services?providerId=${encodeURIComponent(organizationId)}&includeInactive=true&page=${page}&size=${size}`,
      { organizationId }
    );
    return {
      items: extractPageItems(data).map((s) => ({
        ...s,
        status: s.active ? "ACTIVE" : "INACTIVE",
      })),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async listProductsPage(
    organizationId: string,
    page = 1,
    size = 20
  ): Promise<PageResponse<OrgProductItem>> {
    const data = await gatewayFetch<
      PageResponse<BackendProduct> | BackendProduct[]
    >(
      `/products?merchantId=${encodeURIComponent(organizationId)}&includeInactive=true&page=${page}&size=${size}`,
      { organizationId }
    );
    return {
      items: extractPageItems(data).map((p) => ({
        ...p,
        reservedQty: p.reservedQty ?? 0,
        model: p.model ?? null,
        deviceEligibility: p.deviceEligibility ?? "NONE",
        warrantyStartTrigger: p.warrantyStartTrigger ?? "DELIVERY_DATE",
        installable: Boolean(p.installable),
        defaultInstallCategory: p.defaultInstallCategory ?? null,
      })),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async listReturnsPage(
    organizationId: string,
    page = 1,
    size = 20,
    status?: string
  ): Promise<PageResponse<OrgReturnItem>> {
    const query = new URLSearchParams({
      page: String(page),
      size: String(size),
    });
    if (status) query.set("status", status);
    const data = await gatewayFetch<
      PageResponse<BackendOrderReturn> | BackendOrderReturn[]
    >(`/merchant/returns?${query.toString()}`, { organizationId });
    return {
      items: extractPageItems(data).map((r) => ({
        id: r.id,
        orderId: r.orderId,
        orderLineId: r.orderLineId,
        productId: r.productId,
        productName: r.productName,
        buyerName: r.buyerName?.trim() || r.buyerProfileId,
        returnType: r.returnType,
        quantity: r.quantity,
        reason: r.reason,
        status: r.status,
        resolutionNote: r.resolutionNote,
        createdAt: r.createdAt,
        resolvedAt: r.resolvedAt,
        version: r.version,
        receivedAt: r.receivedAt ?? null,
        receivedCondition: r.receivedCondition ?? null,
        inspectionNote: r.inspectionNote ?? null,
        refundAmount: r.refundAmount ?? null,
        refundReference: r.refundReference ?? null,
        refundStatus: r.refundStatus ?? null,
        refundMethod: r.refundMethod ?? null,
        claimVersion: r.claimVersion ?? null,
        claimedByProfileId: r.claimedByProfileId ?? null,
        claimedAt: r.claimedAt ?? null,
        claimExpiresAt: r.claimExpiresAt ?? null,
        proofMediaId: r.proofMediaId ?? null,
        proofObjectKey: r.proofObjectKey ?? null,
        completedAt: r.completedAt ?? null,
      })),
      pagination: extractPaginationMeta(data, page, size),
    };
  },

  async getCommerceCapabilities(
    organizationId: string
  ): Promise<CommerceCapabilities> {
    try {
      const data = await gatewayFetch<Partial<CommerceCapabilities>>(
        "/orders/capabilities",
        { organizationId }
      );
      return {
        codEnabled: Boolean(data?.codEnabled),
        manualRefundClaimEnabled: Boolean(data?.manualRefundClaimEnabled),
      };
    } catch {
      return { codEnabled: false, manualRefundClaimEnabled: false };
    }
  },

  async listServiceCategoryLookup(
    organizationId: string
  ): Promise<ReadonlyMap<string, ServiceCategoryItem>> {
    try {
      const data = await gatewayFetch<ServiceCategoryItem[]>(
        "/service-categories",
        { organizationId }
      );
      return buildCategoryLookup(Array.isArray(data) ? data : []);
    } catch {
      return buildCategoryLookup([]);
    }
  },
};

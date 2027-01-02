import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";
import {
  notificationsClientApi,
  type NotificationItem,
} from "@/shared/api/notifications";

export type { NotificationItem };
import type { CartDto, ProductItem, ServiceItem } from "./storefront.server";
export type { CartDto };

export interface BookingAddressSnapshot {
  addressId?: string | null;
  recipientName?: string | null;
  phoneNumber?: string | null;
  addressLine?: string | null;
  wardName?: string | null;
  provinceName?: string | null;
  formattedAddress?: string | null;
}

export interface BookingWorkUpdate {
  id: string;
  kind: string;
  note?: string | null;
  extraCost?: number | null;
  extraCostStatus?: string | null;
  createdAt?: string | null;
  evidence?: Array<{
    id: string;
    signedUrl?: string | null;
    contentType?: string | null;
  }>;
}

export interface BookingHistoryItem {
  id: string;
  fromStatus?: string | null;
  toStatus: string;
  actorName?: string | null;
  reason?: string | null;
  occurredAt?: string | null;
}

export interface BookingSummary {
  id: string;
  bookingCode?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  serviceCategoryName?: string | null;
  providerId?: string | null;
  providerName?: string | null;
  assignedTechnicianName?: string | null;
  address?: string | null;
  addressSnapshot?: BookingAddressSnapshot | null;
  status: string;
  assignmentStatus?: string | null;
  assignmentGeneration?: number | null;
  preferredStart?: string | null;
  preferredEnd?: string | null;
  quotedAmount?: number | null;
  quotedPrice?: number | null;
  totalAmount?: number | null;
  notes?: string | null;
  issueMediaIds?: string[];
  completionSummary?: string | null;
  rescheduleCount?: number;
  pendingRescheduleStart?: string | null;
  pendingRescheduleEnd?: string | null;
  pendingRescheduleBy?: string | null;
  pendingRescheduleReason?: string | null;
  freeRescheduleAvailable?: boolean;
  workUpdates?: BookingWorkUpdate[];
  history?: BookingHistoryItem[];
  createdAt?: string | null;
  version?: number;
}

export interface AvailabilityPreviewDto {
  status: string;
  reasonCodes?: string[];
  messages?: string[];
  estimatedDurationMinutes?: number;
  priceType?: string;
  basePrice?: number;
  inspectionFee?: number;
  inspectionFeePolicy?: string;
  compatibilityStatus?: string;
}

export interface ServiceOperatingBoundsDto {
  earliestStart: string;
  latestEnd: string;
}

export interface ServiceRequestedWindowDto {
  startsAt: string;
  endsAt: string;
  available: boolean;
  reason: string;
}

export interface ServiceSuggestedWindowDto {
  startsAt: string;
  endsAt: string;
}

export interface ServiceAvailabilityDto {
  serviceId: string;
  providerId: string;
  timezone: string;
  date: string;
  coverageMatched: boolean;
  durationMinutes: number;
  operatingBounds: ServiceOperatingBoundsDto | null;
  requestedWindow: ServiceRequestedWindowDto | null;
  suggestedWindows: ServiceSuggestedWindowDto[];
}

export interface QuotationItemSummary {
  id?: string | null;
  rowIndex?: number;
  type: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface QuotationSummary {
  id: string;
  serviceRequestId?: string | null;
  providerId: string;
  version: number;
  items?: QuotationItemSummary[];
  itemsTotal: number;
  inspectionFeePaid?: number;
  inspectionFeeCredit?: number;
  totalDueAfterCredit: number;
  notes?: string | null;
  rejectionReason?: string | null;
  validUntil?: string | null;
  status: string;
  repairBookingId?: string | null;
}

export interface ServiceRequestSummary {
  id: string;
  requestType: string;
  serviceCategory: string;
  priceType?: string;
  requiresOnsiteSurvey?: boolean;
  inspectionFee?: number;
  inspectionFeePolicy?: string | null;
  deviceId?: string | null;
  assignedProviderId?: string | null;
  diagnosticBookingId?: string | null;
  repairBookingId?: string | null;
  acceptedQuotationId?: string | null;
  preferredStart?: string | null;
  preferredEnd?: string | null;
  status: string;
  createdAt?: string | null;
}

export interface OrderSummary {
  id: string;
  orderCode?: string | null;
  merchantId?: string | null;
  merchantName?: string | null;
  status: string;
  paymentStatus?: string | null;
  paymentMethod?: string | null;
  totalAmount: number;
  createdAt?: string | null;
  version?: number;
  installOfferingId?: string | null;
  installProviderId?: string | null;
  installAmount?: number | null;
  installConsentAccepted?: boolean;
  installProductReady?: boolean;
  installEntitlementStatus?: string | null;
  installBookingId?: string | null;
  installOrderLineId?: string | null;
  lines?: Array<{
    id: string;
    productId: string;
    productName?: string | null;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface LocationOption {
  officialCode: string;
  name: string;
  level?: string | null;
  parentCode?: string | null;
}

export interface AddressSummary {
  id: string;
  label?: string | null;
  recipientName?: string | null;
  phoneNumber?: string | null;
  addressLine?: string | null;
  formattedAddress?: string | null;
  provinceCode?: string | null;
  provinceName?: string | null;
  wardCode?: string | null;
  wardName?: string | null;
  defaultShipping?: boolean;
  isDefault?: boolean;
}

export interface HouseholdSummary {
  id: string;
  name: string;
  address?: string | null;
  timezone?: string | null;
  defaultServiceAddressId?: string | null;
  createdAt?: string | null;
}

export interface DeviceSummary {
  id: string;
  householdId?: string | null;
  name?: string | null;
  deviceType?: string | null;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  status?: string | null;
  version?: number;
}

export interface ServiceReviewEligibility {
  eligible: boolean;
  reasonCode?: string | null;
  existingReview?: {
    id: string;
    rating: number;
    comment?: string | null;
    createdAt?: string | null;
  } | null;
}

export interface OrderReturnSummary {
  id: string;
  orderId?: string;
  orderLineId?: string;
  returnType?: string | null;
  quantity?: number;
  reason?: string | null;
  status: string;
  createdAt?: string | null;
}

export interface AiUiBlock {
  type: string;
  title?: string | null;
  name?: string | null;
  summary?: string | null;
  [key: string]: unknown;
}

export interface AiTurnAttachment {
  url: string;
  media_id?: string | null;
  name?: string | null;
  mime_type?: string | null;
}

export interface AiConversationSummary {
  id: string;
  version?: number;
  busy?: boolean;
  active_run_id?: string | null;
  title?: string | null;
  preview?: string | null;
  pinned?: boolean;
  createdAt?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface AiMessageTurnView {
  run_id: string;
  message_id: string;
  version: number;
  prompt: string;
  attachments?: AiTurnAttachment[];
  reply?: string | null;
  lead_text?: string | null;
  reply_kind?: string | null;
  requested_fields?: string[];
  ui_blocks?: AiUiBlock[];
  status: "QUEUED" | "RUNNING" | "STREAMING" | "COMPLETED" | "FAILED" | "CANCELLED" | "TIMED_OUT";
  created_at: string;
  completed_at?: string | null;
}

export interface AiConversationMessagesView {
  conversation_id: string;
  version: number;
  busy: boolean;
  active_run_id?: string | null;
  items: AiMessageTurnView[];
  has_more: boolean;
}

export interface AiRunView {
  run_id: string;
  message_id?: string;
  version?: number;
  reply?: string | null;
  lead_text?: string | null;
  status: "QUEUED" | "RUNNING" | "STREAMING" | "COMPLETED" | "FAILED" | "CANCELLED" | "TIMED_OUT";
  ui_blocks?: AiUiBlock[];
}

export interface WorkEvidenceUploadResponse {
  id: string;
  bookingId?: string;
  contentType?: string | null;
  sizeBytes?: number;
  signedUrl?: string | null;
}

interface PageEnvelope<T> {
  items?: T[];
  content?: T[];
}

function itemsOf<T>(raw: T[] | PageEnvelope<T> | null | undefined): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  return raw.items ?? raw.content ?? [];
}

export const customerClientApi = {
  getCart: () =>
    requestGateway<CartDto>({
      url: "/cart",
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  addCartItem: (body: {
    productId: string;
    quantity: number;
    targetDeviceId?: string | null;
    expectedVersion?: number;
    replaceMerchant?: boolean;
  }) =>
    requestGateway<CartDto>({
      url: "/cart/items",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  updateCartItem: (itemId: string, body: { quantity: number; expectedVersion?: number }) =>
    requestGateway<CartDto>({
      url: `/cart/items/${encodeURIComponent(itemId)}`,
      method: "PATCH",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  removeCartItem: (itemId: string, expectedVersion?: number) =>
    requestGateway<CartDto>({
      url: `/cart/items/${encodeURIComponent(itemId)}${expectedVersion !== undefined ? `?expectedVersion=${expectedVersion}` : ""}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  clearCart: (expectedVersion?: number) =>
    requestGateway<CartDto>({
      url: `/cart${expectedVersion !== undefined ? `?expectedVersion=${expectedVersion}` : ""}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  setCartInstallation: (body: {
    offeringId: string;
    productId: string;
    expectedVersion?: number;
  }) =>
    requestGateway<CartDto>({
      url: "/cart/installation",
      method: "PUT",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  listAffiliatedServices: async (merchantOrgId: string, category?: string | null) => {
    const qs = new URLSearchParams({ merchantOrgId });
    if (category && category.trim()) qs.set("category", category.trim());
    return itemsOf(
      await requestGateway<ServiceItem[] | PageEnvelope<ServiceItem>>({
        url: `/services/affiliated?${qs.toString()}`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    );
  },

  clearCartInstallation: (expectedVersion?: number) =>
    requestGateway<CartDto>({
      url: `/cart/installation${expectedVersion !== undefined ? `?expectedVersion=${expectedVersion}` : ""}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  listServices: async (q?: string) =>
    itemsOf(
      await requestGateway<ServiceItem[] | PageEnvelope<ServiceItem>>({
        url: `/services?size=24${q ? `&q=${encodeURIComponent(q)}` : ""}`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  getService: (id: string) =>
    requestGateway<ServiceItem>({
      url: `/services/${encodeURIComponent(id)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  getServiceAvailability: (
    serviceId: string,
    params: {
      date?: string;
      startsAt?: string;
      endsAt?: string;
      provinceCode?: string | null;
      wardCode?: string | null;
    }
  ) => {
    const qs = new URLSearchParams();
    if (params.date) qs.set("date", params.date);
    if (params.startsAt) qs.set("startsAt", params.startsAt);
    if (params.endsAt) qs.set("endsAt", params.endsAt);
    if (params.provinceCode) qs.set("provinceCode", params.provinceCode);
    if (params.wardCode) qs.set("wardCode", params.wardCode);
    return requestGateway<ServiceAvailabilityDto>({
      url: `/services/${encodeURIComponent(serviceId)}/availability?${qs.toString()}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
  },

  getProduct: (id: string) =>
    requestGateway<ProductItem>({
      url: `/products/${encodeURIComponent(id)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  listProducts: async (q?: string) =>
    itemsOf(
      await requestGateway<ProductItem[] | PageEnvelope<ProductItem>>({
        url: `/products?size=24${q ? `&q=${encodeURIComponent(q)}` : ""}`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listProvinces: async () =>
    itemsOf(
      await requestGateway<LocationOption[] | PageEnvelope<LocationOption>>({
        url: "/locations/provinces",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listWards: async (provinceCode: string) =>
    itemsOf(
      await requestGateway<LocationOption[] | PageEnvelope<LocationOption>>({
        url: `/locations/${encodeURIComponent(provinceCode)}/wards`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listAddresses: async () =>
    itemsOf(
      await requestGateway<AddressSummary[] | PageEnvelope<AddressSummary>>({
        url: "/addresses?size=20",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  createAddress: (body: {
    label: string;
    recipientName: string;
    phoneNumber: string;
    addressLine: string;
    locationCode: string;
    defaultShipping?: boolean;
  }) =>
    requestGateway<AddressSummary>({
      url: "/addresses",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  updateAddress: (
    id: string,
    body: {
      label?: string;
      recipientName?: string;
      phoneNumber?: string;
      addressLine?: string;
      locationCode?: string;
    }
  ) =>
    requestGateway<AddressSummary>({
      url: `/addresses/${encodeURIComponent(id)}`,
      method: "PUT",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  setDefaultAddress: (id: string) =>
    requestGateway<AddressSummary>({
      url: `/addresses/${encodeURIComponent(id)}/default`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
    }),

  deleteAddress: (id: string) =>
    requestGateway<void>({
      url: `/addresses/${encodeURIComponent(id)}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  listHouseholds: async () =>
    itemsOf(
      await requestGateway<HouseholdSummary[] | PageEnvelope<HouseholdSummary>>({
        url: "/households?size=20",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  createHousehold: (body: {
    name: string;
    address?: string;
    timezone?: string;
    defaultServiceAddressId?: string | null;
  }) =>
    requestGateway<HouseholdSummary>({
      url: "/households",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  updateHousehold: (
    id: string,
    body: {
      name?: string;
      address?: string;
      timezone?: string;
      defaultServiceAddressId?: string | null;
    }
  ) =>
    requestGateway<HouseholdSummary>({
      url: `/households/${encodeURIComponent(id)}`,
      method: "PATCH",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  deleteHousehold: (id: string) =>
    requestGateway<void>({
      url: `/households/${encodeURIComponent(id)}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  listDevices: async (householdId?: string) =>
    itemsOf(
      await requestGateway<DeviceSummary[] | PageEnvelope<DeviceSummary>>({
        url: householdId
          ? `/devices?householdId=${encodeURIComponent(householdId)}&size=50`
          : "/devices?size=50",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  createDevice: (body: {
    householdId?: string;
    name: string;
    deviceType: string;
    brand: string;
    model?: string;
    serialNumber?: string;
  }) =>
    requestGateway<DeviceSummary>({
      url: "/devices",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  updateDevice: (
    id: string,
    body: {
      name?: string;
      deviceType?: string;
      brand?: string;
      model?: string;
      serialNumber?: string;
    },
    version?: number
  ) =>
    requestGateway<DeviceSummary>({
      url: `/devices/${encodeURIComponent(id)}`,
      method: "PATCH",
      data: body,
      headers: gatewayHeaders({ personal: true, version }),
    }),

  deleteDevice: (id: string) =>
    requestGateway<{ outcome?: string }>({
      url: `/devices/${encodeURIComponent(id)}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  listBookings: async () =>
    itemsOf(
      await requestGateway<BookingSummary[] | PageEnvelope<BookingSummary>>({
        url: "/bookings?size=30",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  getBooking: (id: string) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  previewBookingAvailability: (body: {
    serviceId: string;
    serviceAddressId?: string | null;
    deviceId?: string | null;
    deviceType?: string | null;
    preferredStart?: string | null;
    preferredEnd?: string | null;
  }) =>
    requestGateway<AvailabilityPreviewDto>({
      url: "/bookings/availability-preview",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  createBooking: (body: {
    serviceId: string;
    serviceAddressId: string;
    preferredStart: string;
    preferredEnd: string;
    deviceId?: string | null;
    deviceType?: string | null;
    notes?: string;
    issueMediaIds?: string[];
    clientRequestId: string;
  }) =>
    requestGateway<BookingSummary>({
      url: "/bookings",
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true }),
        "Idempotency-Key": body.clientRequestId,
      },
    }),

  getBookingIssueMediaUrl: (bookingId: string, mediaId: string) =>
    requestGateway<{ mediaId: string; url: string }>({
      url: `/bookings/${encodeURIComponent(bookingId)}/issue-media/${encodeURIComponent(mediaId)}/url`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  requestBookingReschedule: (
    bookingId: string,
    body: { preferredStart: string; preferredEnd: string; reason?: string },
    version?: number
  ) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(bookingId)}/reschedule-request`,
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true, version }),
    }),

  confirmBookingReschedule: (
    bookingId: string,
    approved: boolean,
    version?: number
  ) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(bookingId)}/reschedule-confirm`,
      method: "POST",
      data: { approved },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  openBookingDispute: (
    bookingId: string,
    body: { reason: string; description?: string; requestedOutcome?: string }
  ) =>
    requestGateway<{ id: string; status: string }>({
      url: `/bookings/${encodeURIComponent(bookingId)}/disputes`,
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  approveWorkUpdateExtraCost: (
    bookingId: string,
    updateId: string,
    body: { approved: boolean; note?: string },
    version?: number
  ) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(bookingId)}/work-updates/${encodeURIComponent(updateId)}/approve-extra-cost`,
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true, version }),
    }),

  requestBookingRevision: (bookingId: string, reason: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(bookingId)}/request-revision`,
      method: "POST",
      data: { reason },
      headers: {
        ...gatewayHeaders({ personal: true, version }),
        "Idempotency-Key": `web-rev-${crypto.randomUUID()}`,
      },
    }),

  createServiceRequest: (
    body: {
      requestType?: string;
      serviceCategory: string;
      serviceOfferingId?: string | null;
      priceType?: string;
      requiresOnsiteSurvey?: boolean;
      inspectionFee?: number;
      inspectionFeePolicy?: string | null;
      deviceId?: string | null;
      preferredProviderId?: string | null;
      serviceAddressId?: string | null;
      preferredStart?: string | null;
      preferredEnd?: string | null;
      issueDescription?: string | null;
      issueMediaIds?: string[];
    },
    idempotencyKey: string
  ) =>
    requestGateway<ServiceRequestSummary>({
      url: "/service-requests",
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true }),
        "Idempotency-Key": idempotencyKey,
      },
    }),

  listServiceRequests: async () =>
    itemsOf(
      await requestGateway<ServiceRequestSummary[] | PageEnvelope<ServiceRequestSummary>>({
        url: "/service-requests?size=20",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listServiceRequestQuotations: async (requestId: string) =>
    itemsOf(
      await requestGateway<QuotationSummary[] | PageEnvelope<QuotationSummary>>({
        url: `/service-requests/${encodeURIComponent(requestId)}/quotations`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  acceptServiceRequestQuotation: (
    requestId: string,
    quoteId: string,
    body: { version: number; repairStart?: string | null; repairEnd?: string | null },
    idempotencyKey: string
  ) =>
    requestGateway<QuotationSummary>({
      url: `/service-requests/${encodeURIComponent(requestId)}/quotations/${encodeURIComponent(quoteId)}/accept`,
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true }),
        "Idempotency-Key": idempotencyKey,
      },
    }),

  rejectServiceRequestQuotation: (
    requestId: string,
    quoteId: string,
    reason: string
  ) =>
    requestGateway<QuotationSummary>({
      url: `/service-requests/${encodeURIComponent(requestId)}/quotations/${encodeURIComponent(quoteId)}/reject`,
      method: "POST",
      data: { reason },
      headers: gatewayHeaders({ personal: true }),
    }),

  cancelBooking: (id: string, reason: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/cancel`,
      method: "POST",
      data: { reason },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  acceptCompletion: (id: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/accept`,
      method: "POST",
      headers: gatewayHeaders({ personal: true, version }),
    }),

  getServiceReviewEligibility: (bookingId: string) =>
    requestGateway<ServiceReviewEligibility>({
      url: `/service-reviews/eligibility/${encodeURIComponent(bookingId)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  createServiceReview: (body: {
    bookingId: string;
    providerId?: string | null;
    rating: number;
    comment: string;
  }) =>
    requestGateway<{ id: string; rating: number; comment?: string | null }>({
      url: "/service-reviews",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  createProductReview: (
    productId: string,
    body: { orderLineId: string; rating: number; comment: string }
  ) =>
    requestGateway<{ id: string; rating: number; comment?: string | null }>({
      url: `/products/${encodeURIComponent(productId)}/reviews`,
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  listOrderReturns: async (orderId: string) =>
    itemsOf(
      await requestGateway<OrderReturnSummary[] | PageEnvelope<OrderReturnSummary>>({
        url: `/orders/${encodeURIComponent(orderId)}/returns`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listMyWarrantyClaims: async () =>
    itemsOf(
      await requestGateway<
        Array<{
          id: string;
          deviceId?: string | null;
          bookingId?: string | null;
          warrantyCategory?: string | null;
          warrantyIssuer?: string | null;
          claimStatus?: string | null;
          issueDescription?: string | null;
          createdAt?: string | null;
        }> | PageEnvelope<{
          id: string;
          deviceId?: string | null;
          bookingId?: string | null;
          warrantyCategory?: string | null;
          warrantyIssuer?: string | null;
          claimStatus?: string | null;
          issueDescription?: string | null;
          createdAt?: string | null;
        }>
      >({
        url: "/warranty-claims?size=30",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  submitWarrantyClaim: (body: {
    bookingId?: string | null;
    deviceId?: string | null;
    householdWarrantyId?: string | null;
    providerId?: string | null;
    warrantyCategory: string;
    warrantyIssuer: string;
    referenceSerial?: string | null;
    issueDescription: string;
    warrantyEvidenceRefs?: string[];
  }) =>
    requestGateway<{ id: string; claimStatus?: string | null }>({
      url: "/warranty-claims",
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true }),
        "Idempotency-Key": `web-wc-${crypto.randomUUID()}`,
      },
    }),

  createOrderLineReturn: (
    orderId: string,
    lineId: string,
    body: { returnType: string; quantity: number; reason: string }
  ) =>
    requestGateway<OrderReturnSummary>({
      url: `/orders/${encodeURIComponent(orderId)}/lines/${encodeURIComponent(lineId)}/returns`,
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  listOrders: async () =>
    itemsOf(
      await requestGateway<OrderSummary[] | PageEnvelope<OrderSummary>>({
        url: "/orders?size=30",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  getOrder: (id: string) =>
    requestGateway<OrderSummary>({
      url: `/orders/${encodeURIComponent(id)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  createOrder: (body: {
    items: Array<{ productId: string; quantity: number; targetDeviceId?: string | null }>;
    shippingAddressId: string;
    paymentMethod: "COD" | "VNPAY";
    installOfferingId?: string | null;
    serviceAddressId?: string | null;
    installConsentAccepted?: boolean;
    idempotencyKey: string;
  }) =>
    requestGateway<OrderSummary>({
      url: "/orders",
      method: "POST",
      data: {
        items: body.items,
        shippingAddressId: body.shippingAddressId,
        paymentMethod: body.paymentMethod,
        installOfferingId: body.installOfferingId ?? undefined,
        serviceAddressId: body.serviceAddressId ?? undefined,
        installConsentAccepted: body.installConsentAccepted ?? undefined,
      },
      headers: {
        ...gatewayHeaders({ personal: true }),
        "Idempotency-Key": body.idempotencyKey,
      },
    }),

  createPaymentAttempt: (orderId: string, idempotencyKey: string, returnUrl?: string) =>
    requestGateway<{ paymentUrl?: string | null; attemptId?: string | null }>({
      url: `/orders/${encodeURIComponent(orderId)}/payment-attempts`,
      method: "POST",
      data: {
        returnUrl:
          returnUrl ??
          (typeof window !== "undefined"
            ? `${window.location.origin}/orders/${encodeURIComponent(orderId)}?paymentReturn=1`
            : undefined),
      },
      headers: {
        ...gatewayHeaders({ personal: true }),
        "Idempotency-Key": idempotencyKey,
      },
    }),

  getUnreadNotificationCount: () => notificationsClientApi.getUnreadCount(),

  listNotifications: () => notificationsClientApi.listNotifications(30),

  markNotificationRead: (id: string) =>
    notificationsClientApi.markNotificationRead(id),

  markAllNotificationsRead: () =>
    notificationsClientApi.markAllNotificationsRead(),

  listAiConversations: async (q?: string) => {
    const params = new URLSearchParams({ limit: "50" });
    if (q && q.trim()) params.set("q", q.trim());
    return itemsOf(
      await requestGateway<
        AiConversationSummary[] | PageEnvelope<AiConversationSummary>
      >({
        url: `/ai/conversations?${params.toString()}`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    );
  },

  createAiConversation: () =>
    requestGateway<AiConversationSummary>({
      url: "/ai/conversations",
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
    }),

  updateAiConversation: (
    conversationId: string,
    body: { title?: string | null; pinned?: boolean }
  ) =>
    requestGateway<AiConversationSummary>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}`,
      method: "PATCH",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  deleteAiConversation: (conversationId: string) =>
    requestGateway<{ deleted?: boolean }>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

  listAiMessages: (conversationId: string) =>
    requestGateway<AiConversationMessagesView>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}/messages?limit=50`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  createAiRun: (
    conversationId: string,
    body: {
      message_id: string;
      expected_version: number;
      message: string;
      address_id?: string | null;
      new_task?: boolean;
      retry_failed?: boolean;
      turn_type?: "text" | "selection" | "control";
      selection_kind?: string | null;
      selected_ref?: string | null;
      control_action?: string | null;
      image_base64?: string | null;
      image_mime_type?: string | null;
      attachments?: AiTurnAttachment[];
    }
  ) =>
    requestGateway<AiRunView>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}/runs`,
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  cancelAiRun: (conversationId: string, runId: string) =>
    requestGateway<{ status?: string }>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}/runs/${encodeURIComponent(runId)}/cancel`,
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
    }),

  createMaintenanceSchedule: (
    deviceId: string,
    body: {
      title: string;
      cadenceMonths: number;
      dueOn: string;
      reminderEnabled?: boolean;
      reminderLeadTimeDays?: number;
    },
    idempotencyKey?: string
  ) =>
    requestGateway<{ id: string; title?: string; status?: string }>({
      url: `/devices/${encodeURIComponent(deviceId)}/maintenance-schedules`,
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true }),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
    }),

  updateMaintenanceSchedule: (
    scheduleId: string,
    body: {
      title?: string;
      cadenceMonths?: number;
      dueOn?: string;
      reminderEnabled?: boolean;
      reminderLeadTimeDays?: number;
    }
  ) =>
    requestGateway<{ id: string; title?: string; status?: string }>({
      url: `/maintenance-schedules/${encodeURIComponent(scheduleId)}`,
      method: "PATCH",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  getAiRun: (conversationId: string, runId: string) =>
    requestGateway<AiRunView>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}/runs/${encodeURIComponent(runId)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),
};

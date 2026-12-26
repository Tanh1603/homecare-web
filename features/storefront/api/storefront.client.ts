import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";
import type { CartDto, ProductItem, ServiceItem } from "./storefront.server";

export interface BookingSummary {
  id: string;
  bookingCode?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  providerId?: string | null;
  providerName?: string | null;
  status: string;
  assignmentStatus?: string | null;
  assignmentGeneration?: number | null;
  preferredStart?: string | null;
  preferredEnd?: string | null;
  quotedAmount?: number | null;
  totalAmount?: number | null;
  notes?: string | null;
  createdAt?: string | null;
  version?: number;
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
  lines?: Array<{
    id: string;
    productId: string;
    productName?: string | null;
    quantity: number;
    unitPrice: number;
  }>;
}

export interface AddressSummary {
  id: string;
  label?: string | null;
  recipientName?: string | null;
  phoneNumber?: string | null;
  formattedAddress?: string | null;
  provinceName?: string | null;
  wardName?: string | null;
  isDefault?: boolean;
}

export interface DeviceSummary {
  id: string;
  name?: string | null;
  deviceType?: string | null;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
}

export interface NotificationItem {
  id: string;
  title?: string | null;
  message?: string | null;
  type?: string | null;
  read?: boolean;
  createdAt?: string | null;
}

export interface AiUiBlock {
  type: string;
  title?: string | null;
  name?: string | null;
  summary?: string | null;
  [key: string]: unknown;
}

export interface AiMessageTurnView {
  run_id: string;
  message_id: string;
  version: number;
  prompt: string;
  reply?: string | null;
  reply_kind?: string | null;
  requested_fields?: string[];
  ui_blocks?: AiUiBlock[];
  status: "QUEUED" | "RUNNING" | "STREAMING" | "COMPLETED" | "FAILED" | "CANCELLED";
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
  status: "QUEUED" | "RUNNING" | "STREAMING" | "COMPLETED" | "FAILED" | "CANCELLED";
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

  listAffiliatedServices: async (merchantOrgId: string) =>
    itemsOf(
      await requestGateway<ServiceItem[] | PageEnvelope<ServiceItem>>({
        url: `/services/affiliated?merchantOrgId=${encodeURIComponent(merchantOrgId)}`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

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

  listProducts: async (q?: string) =>
    itemsOf(
      await requestGateway<ProductItem[] | PageEnvelope<ProductItem>>({
        url: `/products?size=24${q ? `&q=${encodeURIComponent(q)}` : ""}`,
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

  listDevices: async () =>
    itemsOf(
      await requestGateway<DeviceSummary[] | PageEnvelope<DeviceSummary>>({
        url: "/devices?size=50",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  createDevice: (body: { name: string; deviceType: string; brand?: string; model?: string }) =>
    requestGateway<DeviceSummary>({
      url: "/devices",
      method: "POST",
      data: body,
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

  createBooking: (body: {
    serviceId: string;
    serviceAddressId: string;
    preferredStart: string;
    preferredEnd: string;
    deviceId?: string | null;
    notes?: string;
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

  listNotifications: async () =>
    itemsOf(
      await requestGateway<NotificationItem[] | PageEnvelope<NotificationItem>>({
        url: "/notifications?size=30",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  markNotificationRead: (id: string) =>
    requestGateway<void>({
      url: `/notifications/${encodeURIComponent(id)}/read`,
      method: "PATCH",
      headers: gatewayHeaders({ personal: true }),
    }),

  listAiConversations: async () =>
    itemsOf(
      await requestGateway<Array<{ id: string; title?: string | null; createdAt?: string | null }> | PageEnvelope<{ id: string; title?: string | null; createdAt?: string | null }>>({
        url: "/ai/conversations",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  createAiConversation: () =>
    requestGateway<{ id: string; title?: string | null }>({
      url: "/ai/conversations",
      method: "POST",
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
    }
  ) =>
    requestGateway<AiRunView>({
      url: `/ai/conversations/${encodeURIComponent(conversationId)}/runs`,
      method: "POST",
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

export const technicianClientApi = {
  getProfile: () =>
    requestGateway<{
      id: string;
      fullName?: string | null;
      status?: string | null;
      isOnline?: boolean;
      ratingAvg?: number | null;
      specialties?: string[];
      experienceYears?: number;
    }>({
      url: "/technicians/me",
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  listJobs: async () =>
    itemsOf(
      await requestGateway<BookingSummary[] | PageEnvelope<BookingSummary>>({
        url: "/bookings?size=30",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  getJob: (id: string) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  updateOnlineStatus: (online: boolean) =>
    requestGateway<{ id: string; isOnline?: boolean; online?: boolean }>({
      url: "/technicians/me/online-status",
      method: "PATCH",
      data: { online },
      headers: gatewayHeaders({ personal: true }),
    }),

  acceptOffer: (id: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/offer-accept`,
      method: "POST",
      data: {},
      headers: gatewayHeaders({ personal: true, version }),
    }),

  declineOffer: (id: string, reason: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/offer-decline`,
      method: "POST",
      data: { reason },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  createWorkUpdate: (
    id: string,
    body: {
      kind: "ARRIVED" | "DIAGNOSED" | "STARTED" | "IN_PROGRESS" | "NOTE" | "COMPLETED";
      note?: string;
    },
    version?: number
  ) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/work-updates`,
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true, version }),
        "Idempotency-Key": `web-wu-${crypto.randomUUID()}`,
      },
    }),

  markWaitingForParts: (id: string, reason: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/waiting-for-parts`,
      method: "POST",
      data: { reason },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  resumeFromParts: (id: string, note?: string, version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/resume-from-parts`,
      method: "POST",
      data: note ? { note } : {},
      headers: gatewayHeaders({ personal: true, version }),
    }),

  uploadWorkEvidence: (bookingId: string, file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return requestGateway<WorkEvidenceUploadResponse>({
      url: `/bookings/${encodeURIComponent(bookingId)}/work-evidence`,
      method: "POST",
      data: formData,
      headers: gatewayHeaders({ personal: true }),
    });
  },

  submitCompletion: (id: string, workSummary: string, evidenceIds: string[], version?: number) =>
    requestGateway<BookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/complete`,
      method: "POST",
      data: { workSummary, evidenceIds },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  listScheduleRequests: async () =>
    itemsOf(
      await requestGateway<Array<{ id: string; status: string; reason?: string | null; createdAt?: string | null }> | PageEnvelope<{ id: string; status: string; reason?: string | null; createdAt?: string | null }>>({
        url: "/technicians/me/schedule-requests",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listCredentials: async () =>
    itemsOf(
      await requestGateway<Array<{ id: string; status: string; typeName?: string | null; createdAt?: string | null }> | PageEnvelope<{ id: string; status: string; typeName?: string | null; createdAt?: string | null }>>({
        url: "/technicians/me/credentials",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),
};

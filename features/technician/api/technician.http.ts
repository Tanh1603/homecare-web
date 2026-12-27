import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";

export interface TechnicianAddressSnapshot {
  addressId?: string | null;
  recipientName?: string | null;
  phoneNumber?: string | null;
  addressLine?: string | null;
  wardName?: string | null;
  provinceName?: string | null;
  formattedAddress?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}

export interface TechnicianWorkUpdate {
  id: string;
  kind: string;
  note?: string | null;
  extraCost?: number | null;
  createdAt?: string | null;
  evidence?: Array<{
    id: string;
    signedUrl?: string | null;
    contentType?: string | null;
  }>;
}

export interface TechnicianBookingSummary {
  id: string;
  bookingCode?: string | null;
  serviceId?: string | null;
  serviceName?: string | null;
  serviceCategoryName?: string | null;
  providerId?: string | null;
  providerName?: string | null;
  requesterName?: string | null;
  deviceId?: string | null;
  deviceType?: string | null;
  address?: string | null;
  addressSnapshot?: TechnicianAddressSnapshot | null;
  status: string;
  assignmentStatus?: string | null;
  assignmentGeneration?: number | null;
  preferredStart?: string | null;
  preferredEnd?: string | null;
  quotedAmount?: number | null;
  quotedPrice?: number | null;
  totalAmount?: number | null;
  notes?: string | null;
  completionSummary?: string | null;
  workUpdates?: TechnicianWorkUpdate[];
  createdAt?: string | null;
  version?: number;
}

export interface TechnicianNotificationItem {
  id: string;
  title?: string | null;
  message?: string | null;
  type?: string | null;
  read?: boolean;
  createdAt?: string | null;
}

export interface WorkEvidenceUploadResponse {
  id: string;
  signedUrl?: string | null;
  readUrl?: string | null;
  url?: string | null;
  fileName?: string | null;
  contentType?: string | null;
}

interface PageEnvelope<T> {
  items?: T[];
  content?: T[];
}

function itemsOf<T>(data: T[] | PageEnvelope<T> | null | undefined): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.items ?? data.content ?? [];
}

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
      await requestGateway<TechnicianBookingSummary[] | PageEnvelope<TechnicianBookingSummary>>({
        url: "/bookings?size=30",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  getJob: (id: string) =>
    requestGateway<TechnicianBookingSummary>({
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
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/offer-accept`,
      method: "POST",
      data: {},
      headers: gatewayHeaders({ personal: true, version }),
    }),

  declineOffer: (id: string, reason: string, version?: number) =>
    requestGateway<TechnicianBookingSummary>({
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
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/work-updates`,
      method: "POST",
      data: body,
      headers: {
        ...gatewayHeaders({ personal: true, version }),
        "Idempotency-Key": `web-wu-${crypto.randomUUID()}`,
      },
    }),

  markWaitingForParts: (id: string, reason: string, version?: number) =>
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/waiting-for-parts`,
      method: "POST",
      data: { reason },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  resumeFromParts: (id: string, note?: string, version?: number) =>
    requestGateway<TechnicianBookingSummary>({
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
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/complete`,
      method: "POST",
      data: { workSummary, evidenceIds },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  listScheduleRequests: async () =>
    itemsOf(
      await requestGateway<
        | Array<{ id: string; status: string; reason?: string | null; createdAt?: string | null }>
        | PageEnvelope<{ id: string; status: string; reason?: string | null; createdAt?: string | null }>
      >({
        url: "/technicians/me/schedule-requests",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listCredentials: async () =>
    itemsOf(
      await requestGateway<
        | Array<{ id: string; status: string; typeName?: string | null; createdAt?: string | null }>
        | PageEnvelope<{ id: string; status: string; typeName?: string | null; createdAt?: string | null }>
      >({
        url: "/technicians/me/credentials",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  listNotifications: async () =>
    itemsOf(
      await requestGateway<TechnicianNotificationItem[] | PageEnvelope<TechnicianNotificationItem>>({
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
};

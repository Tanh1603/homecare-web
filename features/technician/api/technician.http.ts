import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";
import {
  notificationsClientApi,
  type NotificationItem,
} from "@/shared/api/notifications";

export type TechnicianNotificationItem = NotificationItem;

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
  purpose?: "DIAGNOSTIC" | "REPAIR" | "INSTALLATION" | "REPLACEMENT" | "WARRANTY_REWORK" | string | null;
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

export interface CalendarSlotDto {
  windowId?: string | null;
  startsAt: string;
  endsAt: string;
  localStartTime: string;
  localEndTime: string;
  status: string;
  source?: string | null;
  allocatedBookingId?: string | null;
  version?: number | null;
  projected?: boolean;
}

export interface CalendarDayDto {
  date: string;
  dayOfWeek?: string;
  dayStatus: string;
  projected?: boolean;
  bookingCount?: number;
  exceptionType?: string | null;
  exceptionReason?: string | null;
  slots: CalendarSlotDto[];
}

export interface TechnicianCalendarDto {
  technicianId: string;
  profileId?: string | null;
  fullName?: string;
  status?: string;
  isOnline?: boolean;
  specialties?: string[];
  timezone?: string;
  days: CalendarDayDto[];
}

export type ScheduleRequestType = "LEAVE" | "SHIFT_CHANGE" | "EXTRA_HOURS";

export interface CreateScheduleChangeRequestDto {
  requestType: ScheduleRequestType;
  fromDate: string;
  toDate?: string | null;
  requestedStartTime?: string | null;
  requestedEndTime?: string | null;
  reason?: string | null;
}

export interface ScheduleChangeRequestDto {
  id: string;
  technicianId?: string;
  technicianName?: string;
  organizationId?: string;
  requestType: ScheduleRequestType | string;
  fromDate: string;
  toDate: string;
  requestedStartTime?: string | null;
  requestedEndTime?: string | null;
  reason?: string | null;
  status: string;
  reviewedBy?: string | null;
  reviewNote?: string | null;
  reviewedAt?: string | null;
  version?: number | null;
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

  acceptOffer: (id: string, version?: number, generation?: number | null) =>
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/offer-accept`,
      method: "POST",
      data: generation != null ? { generation } : {},
      headers: gatewayHeaders({ personal: true, version }),
    }),

  declineOffer: (id: string, reason: string, version?: number, generation?: number | null) =>
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/offer-decline`,
      method: "POST",
      data: generation != null ? { reason, generation } : { reason },
      headers: gatewayHeaders({ personal: true, version }),
    }),

  startRework: (id: string, version?: number) =>
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/start-rework`,
      method: "POST",
      data: {},
      headers: gatewayHeaders({ personal: true, version }),
    }),

  reportCustomerNoShow: (
    id: string,
    body: { evidenceId: string; callLogNote: string },
    version?: number
  ) =>
    requestGateway<TechnicianBookingSummary>({
      url: `/bookings/${encodeURIComponent(id)}/customer-no-show`,
      method: "POST",
      data: body,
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

  getMyCalendar: (from: string, to: string) =>
    requestGateway<TechnicianCalendarDto>({
      url: `/technicians/me/calendar?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    }),

  listScheduleRequests: async (status?: string) =>
    itemsOf(
      await requestGateway<
        ScheduleChangeRequestDto[] | PageEnvelope<ScheduleChangeRequestDto>
      >({
        url: status
          ? `/technicians/me/schedule-requests?status=${encodeURIComponent(status)}`
          : "/technicians/me/schedule-requests",
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  submitScheduleRequest: (body: CreateScheduleChangeRequestDto) =>
    requestGateway<ScheduleChangeRequestDto>({
      url: "/technicians/me/schedule-requests",
      method: "POST",
      data: body,
      headers: gatewayHeaders({ personal: true }),
    }),

  cancelScheduleRequest: (requestId: string) =>
    requestGateway<ScheduleChangeRequestDto>({
      url: `/technicians/me/schedule-requests/${encodeURIComponent(requestId)}`,
      method: "DELETE",
      headers: gatewayHeaders({ personal: true }),
    }),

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

  getUnreadNotificationCount: () => notificationsClientApi.getUnreadCount(),

  listNotifications: () => notificationsClientApi.listNotifications(30),

  markNotificationRead: (id: string) =>
    notificationsClientApi.markNotificationRead(id),

  markAllNotificationsRead: () =>
    notificationsClientApi.markAllNotificationsRead(),
};

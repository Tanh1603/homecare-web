import { gatewayHeaders, requestGateway } from "@/shared/api/http-client";

export interface NotificationItem {
  id: string;
  title?: string | null;
  body?: string | null;
  /** Legacy alias kept for compatibility with older mocks/tests */
  message?: string | null;
  eventType?: string | null;
  /** Legacy alias kept for compatibility */
  type?: string | null;
  deeplink?: string | null;
  read?: boolean;
  readAt?: string | null;
  createdAt?: string | null;
}

interface PageEnvelope<T> {
  items?: T[];
  content?: T[];
}

function extractItems<T>(data: T[] | PageEnvelope<T> | null | undefined): T[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  return data.items ?? data.content ?? [];
}

export const notificationsClientApi = {
  getUnreadCount: async (): Promise<number> => {
    const res = await requestGateway<{ count?: number } | number>({
      url: "/notifications/unread-count",
      method: "GET",
      headers: gatewayHeaders({ personal: true }),
    });
    if (typeof res === "number") return Math.max(0, res);
    return Math.max(0, Number(res?.count ?? 0));
  },

  listNotifications: async (size = 30): Promise<NotificationItem[]> =>
    extractItems(
      await requestGateway<NotificationItem[] | PageEnvelope<NotificationItem>>({
        url: `/notifications?size=${size}`,
        method: "GET",
        headers: gatewayHeaders({ personal: true }),
      })
    ),

  markNotificationRead: (id: string) =>
    requestGateway<NotificationItem>({
      url: `/notifications/${encodeURIComponent(id)}/read`,
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
    }),

  markAllNotificationsRead: () =>
    requestGateway<Record<string, number>>({
      url: "/notifications/read-all",
      method: "POST",
      headers: gatewayHeaders({ personal: true }),
    }),
};

/**
 * Safely maps a backend notification deeplink (e.g. "homecare://bookings/<id>",
 * "/bookings/<id>", "/orders/<id>") to an internal Next.js path for the active portal.
 * Returns null for unrecognized or external URLs.
 */
export function resolveNotificationHref(
  deeplink: string | null | undefined,
  portal: "customer" | "technician"
): string | null {
  const raw = deeplink?.trim();
  if (!raw) return null;

  let path = raw;
  if (/^homecare:\/\//i.test(raw)) {
    path = `/${raw.replace(/^homecare:\/\//i, "").replace(/^\/+/, "")}`;
  } else if (/^[a-z][a-z0-9+.-]*:/i.test(raw) || raw.startsWith("//")) {
    return null;
  } else if (!raw.startsWith("/")) {
    path = `/${raw}`;
  }

  const [pathname] = path.split(/[?#]/);
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return null;

  const [resource, id] = segments;
  if (portal === "technician") {
    if ((resource === "bookings" || resource === "requests" || resource === "jobs") && id) {
      return `/technician/jobs/${encodeURIComponent(id)}`;
    }
    if (resource === "technician") {
      return path;
    }
    if (resource === "schedule" || resource === "schedule-requests") {
      return "/technician/schedule";
    }
    return null;
  }

  if ((resource === "bookings" || resource === "requests") && id) {
    return `/bookings/${encodeURIComponent(id)}`;
  }
  if (resource === "bookings" || resource === "requests") {
    return "/bookings";
  }
  if (resource === "orders" && id) {
    return `/orders/${encodeURIComponent(id)}`;
  }
  if (resource === "orders") {
    return "/orders";
  }
  if (resource === "services" && id) {
    return `/services/${encodeURIComponent(id)}`;
  }
  if (resource === "products" && id) {
    return `/products/${encodeURIComponent(id)}`;
  }
  if (resource === "appliances" || resource === "devices") {
    return "/appliances";
  }
  return null;
}

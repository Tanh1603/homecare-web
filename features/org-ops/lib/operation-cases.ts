import type { PageResponse } from "@/shared/api/api-envelope";
import type {
  OrgBookingItem,
  OrgServiceRequestItem,
} from "../api/org-ops.adapter";

export const REQUEST_STATUSES = {
  AWAITING_PROVIDER: "Chờ đơn vị phản hồi",
  DIAGNOSTIC_BOOKED: "Đã đặt lịch khảo sát",
  AWAITING_QUOTATION: "Chờ lập báo giá",
  QUOTATION_SENT: "Đã gửi báo giá",
  QUOTATION_REJECTED: "Khách từ chối báo giá",
  AWAITING_ALTERNATIVE: "Chờ chọn đơn vị khác",
  AWAITING_WARRANTY_FALLBACK_CONSENT: "Chờ xác nhận đổi phương án bảo hành",
  AWAITING_PAID_REPAIR_CONSENT: "Chờ xác nhận sửa tính phí",
  BOOKED: "Đã chốt lịch",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
  EXPIRED: "Hết hạn",
} as const;

export interface RequestPrimaryActionDescriptor {
  kind: "ACCEPT" | "VIEW_SURVEY" | "ISSUE_QUOTE" | "VIEW_REPAIR" | "NONE";
  label: string;
  stageSummary: string;
}

export function resolveRequestPrimaryAction(
  r: OrgServiceRequestItem
): RequestPrimaryActionDescriptor {
  if (r.status === "AWAITING_PROVIDER") {
    return {
      kind: "ACCEPT",
      label: r.priceType === "FIXED" ? "Nhận việc theo giá cố định" : "Tiếp nhận yêu cầu",
      stageSummary: "Chờ tổ chức tiếp nhận yêu cầu mới",
    };
  }
  if (r.status === "DIAGNOSTIC_BOOKED") {
    if (r.diagnosticBookingId) {
      return {
        kind: "VIEW_SURVEY",
        label: "Xem & điều phối khảo sát",
        stageSummary: "Đang xử lý lịch khảo sát tại nhà",
      };
    }
    return {
      kind: "ISSUE_QUOTE",
      label: "Gửi báo giá",
      stageSummary: "Sẵn sàng kiểm tra kết quả khảo sát để báo giá",
    };
  }
  if (r.status === "AWAITING_QUOTATION") {
    return {
      kind: "ISSUE_QUOTE",
      label: "Phát hành báo giá ban đầu",
      stageSummary: "Chờ tổ chức lập & gửi báo giá cho khách hàng",
    };
  }
  if (r.status === "QUOTATION_SENT") {
    return {
      kind: "NONE",
      label: "Chờ khách hàng duyệt báo giá",
      stageSummary: "Đã gửi báo giá — chờ khách hàng chấp nhận hoặc từ chối",
    };
  }
  if (r.status === "BOOKED" && r.repairBookingId) {
    return {
      kind: "VIEW_REPAIR",
      label: "Mở lịch sửa chữa",
      stageSummary:
        r.priceType === "FIXED"
          ? "Đã chốt lịch giá cố định — điều phối & theo dõi trên lịch hẹn"
          : "Khách đã duyệt báo giá — điều phối & theo dõi lịch sửa chữa",
    };
  }
  return {
    kind: "NONE",
    label: REQUEST_STATUSES[r.status as keyof typeof REQUEST_STATUSES] ?? r.status,
    stageSummary: "Theo dõi thông tin yêu cầu dịch vụ",
  };
}

export interface CaseTimelineStep {
  id: string;
  label: string;
  state: "done" | "current" | "upcoming" | "terminated";
}

export function buildCaseTimeline(
  serviceCase: OperationCase,
  activeBookingStatus?: string | null
): CaseTimelineStep[] {
  const req = serviceCase.request;
  const bookingStatus = activeBookingStatus ?? serviceCase.bookings[0]?.status ?? null;
  const isFixed = req ? req.priceType === "FIXED" : true;
  const isTerminalCancel =
    ["CANCELLED", "REJECTED", "EXPIRED", "QUOTATION_REJECTED", "AWAITING_ALTERNATIVE"].includes(
      req?.status ?? ""
    ) || ["CANCELLED", "CUSTOMER_NO_SHOW", "CLOSED_UNRESOLVED"].includes(bookingStatus ?? "");

  if (req && !isFixed) {
    const steps: { id: string; label: string }[] = [
      { id: "receive", label: "Tiếp nhận" },
      ...(req.requiresOnsiteSurvey || Boolean(req.diagnosticBookingId)
        ? [{ id: "survey", label: "Khảo sát" }]
        : []),
      { id: "quote", label: "Báo giá" },
      { id: "dispatch", label: "Điều phối" },
      { id: "execute", label: "Thực hiện" },
      { id: "accept", label: "Nghiệm thu" },
    ];

    let activeId = "receive";
    if (req.status === "AWAITING_PROVIDER") activeId = "receive";
    else if (req.status === "DIAGNOSTIC_BOOKED") activeId = "survey";
    else if (req.status === "AWAITING_QUOTATION" || req.status === "QUOTATION_SENT") activeId = "quote";
    else if (req.status === "BOOKED") {
      if (!bookingStatus || bookingStatus === "REQUESTED") activeId = "dispatch";
      else if (["ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS", "REVISION_REQUESTED"].includes(bookingStatus))
        activeId = "execute";
      else activeId = "accept";
    }

    const activeIdx = steps.findIndex((s) => s.id === activeId);
    const allDone = ["ACCEPTED", "COMPLETED"].includes(bookingStatus ?? "");
    return steps.map((s, idx) => ({
      ...s,
      state: allDone
        ? "done"
        : isTerminalCancel && idx === Math.max(0, activeIdx)
          ? "terminated"
          : idx < activeIdx
            ? "done"
            : idx === activeIdx
              ? "current"
              : "upcoming",
    }));
  }

  const steps = [
    ...(req ? [{ id: "receive", label: "Tiếp nhận" }] : []),
    { id: "dispatch", label: "Điều phối KTV" },
    { id: "execute", label: "Thực hiện" },
    { id: "accept", label: "Nghiệm thu" },
  ];
  let activeId = req?.status === "AWAITING_PROVIDER" ? "receive" : "dispatch";
  if (bookingStatus && bookingStatus !== "REQUESTED") {
    activeId = ["ASSIGNED", "IN_PROGRESS", "WAITING_FOR_PARTS", "REVISION_REQUESTED"].includes(
      bookingStatus
    )
      ? "execute"
      : "accept";
  }
  const activeIdx = steps.findIndex((s) => s.id === activeId);
  const allDone = ["ACCEPTED", "COMPLETED"].includes(bookingStatus ?? "");
  return steps.map((s, idx) => ({
    ...s,
    state: allDone
      ? "done"
      : isTerminalCancel && idx === Math.max(0, activeIdx)
        ? "terminated"
        : idx < activeIdx
          ? "done"
          : idx === activeIdx
            ? "current"
            : "upcoming",
  }));
}

export function resolveCaseOwnerLabel(
  serviceCase: OperationCase,
  activeBookingStatus?: string | null,
  pendingRescheduleBy?: string | null
): string {
  const req = serviceCase.request;
  const bStatus = activeBookingStatus ?? serviceCase.bookings[0]?.status;
  if (pendingRescheduleBy === "CUSTOMER") return "Chờ Tổ chức xác nhận đổi lịch";
  if (pendingRescheduleBy === "PROVIDER") return "Chờ Khách hàng xác nhận đổi lịch";
  if (req?.status === "AWAITING_PROVIDER") return "Chờ Tổ chức tiếp nhận";
  if (req?.status === "AWAITING_QUOTATION") return "Chờ Tổ chức gửi báo giá";
  if (req?.status === "QUOTATION_SENT") return "Chờ Khách hàng duyệt báo giá";
  if (req?.status === "AWAITING_ALTERNATIVE") return "Chờ Khách hàng chọn đối tác";
  if (bStatus === "REQUESTED") return "Chờ Tổ chức điều phối KTV";
  if (bStatus === "ASSIGNED") return "Chờ Kỹ thuật viên đến nơi";
  if (bStatus === "IN_PROGRESS" || bStatus === "REVISION_REQUESTED") return "Kỹ thuật viên đang xử lý";
  if (bStatus === "WAITING_FOR_PARTS") return "Chờ linh kiện / báo giá phát sinh";
  if (bStatus === "COMPLETED_PENDING_ACCEPTANCE") return "Chờ Khách hàng nghiệm thu";
  if (bStatus === "DISPUTED") return "Đang xử lý tranh chấp";
  if (["ACCEPTED", "COMPLETED"].includes(bStatus ?? "")) return "Đã hoàn tất";
  if (["CANCELLED", "REJECTED", "EXPIRED", "CUSTOMER_NO_SHOW", "CLOSED_UNRESOLVED"].includes(bStatus ?? req?.status ?? "")) {
    return "Đã đóng";
  }
  return "Đang theo dõi";
}

export interface OperationCase {
  key: string;
  request: OrgServiceRequestItem | null;
  bookings: OrgBookingItem[];
  status: string;
  createdAt: string;
}
export interface OperationCaseFilters {
  page: number;
  size: number;
  search?: string;
  status?: string;
  purpose?: string;
  queue?: string;
}
export function buildOperationCases(
  requests: OrgServiceRequestItem[],
  bookings: OrgBookingItem[],
): OperationCase[] {
  const byId = new Map(bookings.map((b) => [b.id, b]));
  const linked = new Set<string>();
  const cases: OperationCase[] = [
    ...new Map(requests.map((r) => [r.id, r])).values(),
  ].map((request) => {
    const appointments = [
      ...new Set([request.diagnosticBookingId, request.repairBookingId]),
    ].flatMap((id) => (id && byId.has(id) ? [byId.get(id)!] : []));
    appointments.forEach((b) => linked.add(b.id));
    const current =
      request.status === "BOOKED"
        ? appointments.find((b) => b.id === request.repairBookingId)
        : request.status === "DIAGNOSTIC_BOOKED"
          ? appointments.find((b) => b.id === request.diagnosticBookingId)
          : null;
    return {
      key: `request:${request.id}`,
      request,
      bookings: appointments,
      status: current?.status ?? request.status,
      createdAt: request.createdAt,
    };
  });
  for (const booking of byId.values())
    if (!linked.has(booking.id))
      cases.push({
        key: `booking:${booking.id}`,
        request: null,
        bookings: [booking],
        status: booking.status,
        createdAt: booking.createdAt ?? "",
      });
  return cases.sort(
    (a, b) =>
      b.createdAt.localeCompare(a.createdAt) || a.key.localeCompare(b.key),
  );
}
export async function collectOperationPages<T>(
  load: (page: number) => Promise<PageResponse<T>>,
): Promise<T[]> {
  const first = await load(1);
  const items = [...first.items];
  for (let page = 2; page <= first.pagination.totalPages; page++)
    items.push(...(await load(page)).items);
  return items;
}
const CLOSED = new Set([
  "ACCEPTED",
  "COMPLETED",
  "CANCELLED",
  "CLOSED_UNRESOLVED",
  "EXPIRED",
  "REJECTED",
  "CUSTOMER_NO_SHOW",
]);
export function paginateOperationCases(
  cases: OperationCase[],
  filters: OperationCaseFilters,
): PageResponse<OperationCase> {
  const search = (filters.search?.trim() ?? "")
    .replace(/^#+/, "")
    .toLocaleLowerCase("vi");
  const bypassActiveOnlyQueue =
    filters.queue === "active" && (Boolean(filters.status) || Boolean(search));
  const filtered = cases.filter(
    (c) =>
      (!filters.status ||
        c.status === filters.status ||
        c.request?.status === filters.status ||
        c.bookings.some((b) => b.status === filters.status)) &&
      (!filters.purpose ||
        c.bookings.some((b) => b.purpose === filters.purpose)) &&
      (!filters.queue ||
        filters.queue === "all" ||
        bypassActiveOnlyQueue ||
        (filters.queue === "history"
          ? CLOSED.has(c.status)
          : !CLOSED.has(c.status))) &&
      (!search ||
        [
          c.key,
          c.request?.requesterName,
          c.request?.serviceCategory,
          c.request?.address,
          ...c.bookings.flatMap((b) => [
            b.id,
            b.customerName,
            b.technicianName,
            b.serviceName,
            b.address,
          ]),
        ]
          .join(" ")
          .toLocaleLowerCase("vi")
          .includes(search)),
  );
  const totalPages = Math.ceil(filtered.length / filters.size);
  const page = Math.min(Math.max(1, filters.page), Math.max(1, totalPages));
  return {
    items: filtered.slice((page - 1) * filters.size, page * filters.size),
    pagination: {
      page,
      size: filters.size,
      totalItems: filtered.length,
      totalPages,
    },
  };
}

const PRESERVED_LIST_KEYS = ["page", "search", "queue", "status", "purpose"] as const;

export function buildOperationsListHref(
  rawParams?: Record<string, string | undefined> | null
): string {
  if (!rawParams) return "/org/operations";
  const next = new URLSearchParams();
  for (const key of PRESERVED_LIST_KEYS) {
    const value = rawParams[key]?.trim();
    if (value) next.set(key, value);
  }
  const qs = next.toString();
  return qs ? `/org/operations?${qs}` : "/org/operations";
}

export function buildOperationCaseHref(
  caseKey: string,
  rawListParams?: Record<string, string | undefined> | null,
  appointmentId?: string | null
): string {
  const basePath = `/org/operations/${encodeURIComponent(caseKey)}`;
  const next = new URLSearchParams();
  if (appointmentId?.trim()) {
    next.set("appointment", appointmentId.trim());
  }
  const returnTo = buildOperationsListHref(rawListParams);
  if (returnTo !== "/org/operations") {
    next.set("returnTo", returnTo);
  }
  const qs = next.toString();
  return qs ? `${basePath}?${qs}` : basePath;
}

export function resolveSafeOperationsReturnHref(
  rawReturnTo?: string | null
): string {
  const trimmed = rawReturnTo?.trim();
  if (!trimmed || trimmed.startsWith("//") || !trimmed.startsWith("/org/operations")) {
    return "/org/operations";
  }
  if (trimmed === "/org/operations") return trimmed;
  if (!trimmed.startsWith("/org/operations?")) return "/org/operations";
  return trimmed;
}

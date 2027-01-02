"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileText,
  PackageCheck,
  Play,
  Receipt,
  Scale,
  UserCheck,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import type { OrgBookingItem, OrgServiceRequestItem } from "../api/org-ops.adapter";
import { bookingPaymentKey, orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import {
  buildCaseTimeline,
  REQUEST_STATUSES,
  resolveCaseOwnerLabel,
  type OperationCase,
} from "../lib/operation-cases";
import { formatBookingServiceName, getServiceCategoryLabel } from "../lib/service-labels";
import {
  buildCategoryLookup,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";
import { OrgBookingAssignDialog, bookingAssignmentAction, formatBookingTime } from "./org-booking-assign-dialog";
import { OrgBookingPaymentsDrawer } from "./org-booking-payments-drawer";
import { canIssueRevisedQuotation, hasRecordedOnsiteSurvey, OrgQuotationDrawer } from "./org-quotation-drawer";
import { OrgDisputeResponseDrawer } from "@/features/disputes/components/org-dispute-response-drawer";
import { warrantiesHttpApi } from "@/features/warranties/api/warranties.http";
import { OrgPartsReviewDrawer } from "@/features/warranties/components/org-parts-review-drawer";
import { normalizeMediaUrl } from "@/shared/api/media-upload";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/shared/ui/dialog";
import { FormDrawer, FormField } from "@/shared/ui/form-drawer";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";
import { cn, formatDateTime, formatShortId, formatVnd } from "@/shared/lib/utils";

type OverlayState =
  | { kind: "NONE" }
  | { kind: "ACCEPT_FIXED" }
  | { kind: "REJECT_REQUEST" }
  | { kind: "QUOTE"; mode: "ISSUE" | "REVISE"; surveyReport: BookingDetailDto | null }
  | { kind: "ASSIGN"; booking: OrgBookingItem }
  | { kind: "PAYMENT"; bookingId: string }
  | { kind: "PARTS"; bookingId: string }
  | { kind: "DISPUTE"; bookingId: string }
  | { kind: "CANCEL_BOOKING"; booking: BookingDetailDto }
  | { kind: "RESCHEDULE"; booking: BookingDetailDto };

const RESCHEDULABLE = new Set(["REQUESTED", "ASSIGNED", "WAITING_FOR_PARTS"]);
const TERMINAL = new Set(["COMPLETED", "ACCEPTED", "CANCELLED", "CUSTOMER_NO_SHOW", "CLOSED_UNRESOLVED"]);
const PAYMENT_CLOSED = new Set(["CANCELLED", "CUSTOMER_NO_SHOW", "CLOSED_UNRESOLVED"]);
const PARTS_ACTIVE_STATUSES = new Set(["IN_PROGRESS", "WAITING_FOR_PARTS", "REVISION_REQUESTED"]);

const PART_SOURCE_LABELS: Record<string, string> = {
  PROVIDER_INVENTORY: "Kho đối tác",
  PROVIDER_SUPPLIER: "NCC đối tác",
  EXTERNAL_SUPPLIER: "Mua ngoài",
  CUSTOMER_SUPPLIED: "Khách cung cấp",
};

const PARTS_REQUEST_STATUS_LABELS: Record<string, string> = {
  PENDING_PROVIDER_APPROVAL: "Chờ đơn vị duyệt",
  PROVIDER_APPROVED: "Đã duyệt cấp",
  PROVIDER_REJECTED: "Đã từ chối",
  CUSTOMER_PART_REFUSED: "Từ chối đồ khách",
  USED: "Đã lắp đặt",
  CANCELLED: "Đã hủy",
};

function hasTechnicianArrived(booking?: BookingDetailDto | null): boolean {
  if (!booking?.workUpdates?.length) return false;
  return booking.workUpdates.some((u) => u.kind?.toUpperCase() === "ARRIVED");
}

function canRescheduleBooking(booking?: BookingDetailDto | null): boolean {
  if (!booking || !RESCHEDULABLE.has(booking.status)) return false;
  return !(booking.status === "ASSIGNED" && hasTechnicianArrived(booking));
}

function canCancelBooking(booking?: BookingDetailDto | null): boolean {
  if (!booking) return false;
  return (booking.status === "REQUESTED" || booking.status === "ASSIGNED") && !hasTechnicianArrived(booking);
}

function toSummaryBooking(d: BookingDetailDto): OrgBookingItem {
  return {
    id: d.id,
    customerName: d.requesterName ?? "Khách hàng",
    serviceName: d.serviceName ?? "Dịch vụ",
    purpose: d.purpose,
    technicianId: d.assignedTechnicianId ?? null,
    technicianName: d.assignedTechnicianName ?? null,
    address: d.address,
    addressSnapshot: d.addressSnapshot ?? null,
    status: d.status,
    allocationStatus: d.allocationStatus,
    totalAmount: d.quotedPrice,
    scheduledAt: d.preferredStart ?? null,
    scheduledEnd: d.preferredEnd,
    rescheduleCount: d.rescheduleCount,
    pendingRescheduleStart: d.pendingRescheduleStart,
    pendingRescheduleEnd: d.pendingRescheduleEnd,
    pendingRescheduleBy: d.pendingRescheduleBy,
    pendingRescheduleReason: d.pendingRescheduleReason,
    createdAt: d.createdAt,
    version: d.version ?? 0,
  };
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function OrgOperationCaseDetail({
  organizationId,
  serviceCase,
  selectedBookingId,
  onSelectBooking,
  onBackToList,
}: {
  organizationId: string;
  serviceCase: OperationCase;
  selectedBookingId?: string | null;
  onSelectBooking: (id: string | null) => void;
  onBackToList?: () => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const request = serviceCase.request;
  const categoriesQuery = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categoriesQuery.data),
    [categoriesQuery.data]
  );

  const appointmentIds = React.useMemo(
    () =>
      [
        ...new Set(
          [
            request?.repairBookingId,
            request?.diagnosticBookingId,
            ...serviceCase.bookings.map((b) => b.id),
          ].filter((id): id is string => Boolean(id))
        ),
      ],
    [request?.diagnosticBookingId, request?.repairBookingId, serviceCase.bookings]
  );

  const activeBookingId =
    selectedBookingId && appointmentIds.includes(selectedBookingId)
      ? selectedBookingId
      : appointmentIds[0] ?? null;

  const [overlay, setOverlay] = React.useState<OverlayState>({ kind: "NONE" });
  const [fixedPriceInput, setFixedPriceInput] = React.useState(() =>
    request?.agreedFixedPrice && request.agreedFixedPrice > 0 ? String(request.agreedFixedPrice) : ""
  );
  const [rejectReason, setRejectReason] = React.useState("");
  const [cancelReason, setCancelReason] = React.useState("");
  const [rescheduleStart, setRescheduleStart] = React.useState("");
  const [rescheduleEnd, setRescheduleEnd] = React.useState("");
  const [rescheduleReason, setRescheduleReason] = React.useState("");

  const bookingDetailQuery = useQuery({
    queryKey: ["org", organizationId, "booking-detail", activeBookingId],
    queryFn: () => orgOpsHttpApi.getBooking(organizationId, activeBookingId!),
    enabled: Boolean(activeBookingId),
    refetchOnWindowFocus: true,
  });

  const partsUsageQuery = useQuery({
    queryKey: ["org", organizationId, "booking-parts-usage", activeBookingId],
    queryFn: () => orgOpsHttpApi.listBookingPartsUsage(organizationId, activeBookingId!),
    enabled: Boolean(activeBookingId),
  });

  const partsRequestsQuery = useQuery({
    queryKey: ["org", "parts-requests", activeBookingId],
    queryFn: () => warrantiesHttpApi.orgListPartsRequests(activeBookingId!),
    enabled: Boolean(activeBookingId),
  });

  const diagQuery = useQuery({
    queryKey: ["org", organizationId, "booking-detail", request?.diagnosticBookingId],
    queryFn: () => orgOpsHttpApi.getBooking(organizationId, request!.diagnosticBookingId!),
    enabled: Boolean(
      request?.diagnosticBookingId && request.diagnosticBookingId !== activeBookingId
    ),
  });

  const activeBooking = bookingDetailQuery.data ?? null;
  const diagnosticBooking =
    activeBookingId === request?.diagnosticBookingId ? activeBooking : diagQuery.data ?? null;

  const paymentTargetId =
    activeBooking?.id ?? request?.repairBookingId ?? request?.diagnosticBookingId ?? null;
  const paymentSummaryQuery = useQuery({
    queryKey: bookingPaymentKey(organizationId, paymentTargetId ?? "none"),
    queryFn: () => orgOpsHttpApi.getBookingPayments(organizationId, paymentTargetId!),
    enabled: Boolean(paymentTargetId),
  });

  const refreshAll = React.useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: ["org", organizationId, "booking-detail"] });
    void queryClient.invalidateQueries({ queryKey: ["org", organizationId, "booking-parts-usage"] });
    void queryClient.invalidateQueries({ queryKey: ["org", "parts-requests"] });
    void queryClient.invalidateQueries({ queryKey: bookingPaymentKey(organizationId, paymentTargetId ?? "none") });
    router.refresh();
  }, [organizationId, paymentTargetId, queryClient, router]);

  const [acceptedRequestId, setAcceptedRequestId] = React.useState<string | null>(null);
  const acceptedLocally = acceptedRequestId !== null && acceptedRequestId === request?.id;

  const handleBookingConflict = React.useCallback(
    (err: unknown, fallback: string) => {
      if (
        typeof err === "object" &&
        err !== null &&
        "status" in err &&
        (Number((err as { status: unknown }).status) === 412 ||
          Number((err as { status: unknown }).status) === 428)
      ) {
        refreshAll();
        toast.error("Dữ liệu lịch hẹn vừa thay đổi, hệ thống đã tải lại phiên bản mới nhất. Vui lòng thử lại.");
        return;
      }
      toast.error(err instanceof Error ? err.message : fallback);
    },
    [refreshAll]
  );

  const acceptMutation = useMutation({
    mutationFn: ({ agreedFixedPrice }: { agreedFixedPrice?: number }) =>
      orgOpsHttpApi.acceptServiceRequest(organizationId, request!.id, agreedFixedPrice ?? 0),
    onSuccess: () => {
      setAcceptedRequestId(request?.id ?? null);
      setOverlay({ kind: "NONE" });
      toast.success("Đã tiếp nhận yêu cầu dịch vụ.");
      refreshAll();
    },
    onError: (err) => handleBookingConflict(err, "Không thể tiếp nhận."),
  });

  const rejectMutation = useMutation({
    mutationFn: (reason: string) => orgOpsHttpApi.rejectServiceRequest(organizationId, request!.id, reason),
    onSuccess: () => {
      setOverlay({ kind: "NONE" });
      setRejectReason("");
      toast.success("Đã từ chối yêu cầu.");
      refreshAll();
    },
    onError: (err) => handleBookingConflict(err, "Không thể từ chối."),
  });

  const cancelBookingMutation = useMutation({
    mutationFn: (vars: { bookingId: string; version: number; reason: string }) =>
      orgOpsHttpApi.cancelBooking(organizationId, vars.bookingId, vars.version, vars.reason),
    onSuccess: (updated) => {
      setOverlay({ kind: "NONE" });
      setCancelReason("");
      if (updated && activeBookingId) {
        queryClient.setQueryData(["org", organizationId, "booking-detail", activeBookingId], updated);
      }
      toast.success("Đã hủy lịch hẹn.");
      refreshAll();
    },
    onError: (err) => handleBookingConflict(err, "Không thể hủy lịch hẹn."),
  });

  const proposeRescheduleMutation = useMutation({
    mutationFn: (vars: { bookingId: string; version: number; start: string; end: string; reason?: string }) =>
      orgOpsHttpApi.requestReschedule(organizationId, vars.bookingId, vars.version, {
        preferredStart: vars.start,
        preferredEnd: vars.end,
        reason: vars.reason,
      }),
    onSuccess: (updated) => {
      setOverlay({ kind: "NONE" });
      if (updated && activeBookingId) {
        queryClient.setQueryData(["org", organizationId, "booking-detail", activeBookingId], updated);
      }
      toast.success("Đã gửi đề xuất đổi lịch cho khách hàng.");
      refreshAll();
    },
    onError: (err) => handleBookingConflict(err, "Không thể đổi lịch."),
  });

  const confirmRescheduleMutation = useMutation({
    mutationFn: (vars: { bookingId: string; version: number; approved: boolean }) =>
      orgOpsHttpApi.confirmReschedule(organizationId, vars.bookingId, vars.version, {
        approved: vars.approved,
      }),
    onSuccess: (updated, vars) => {
      if (updated && activeBookingId) {
        queryClient.setQueryData(["org", organizationId, "booking-detail", activeBookingId], updated);
      }
      toast.success(vars.approved ? "Đã xác nhận đổi lịch." : "Đã từ chối đề xuất đổi lịch.");
      refreshAll();
    },
    onError: (err) => handleBookingConflict(err, "Không thể phản hồi đổi lịch."),
  });

  const resumeFromPartsMutation = useMutation({
    mutationFn: (vars: { bookingId: string; version?: number; note?: string }) =>
      orgOpsHttpApi.resumeFromWaitingForParts(organizationId, vars.bookingId, vars.version, {
        note: vars.note,
      }),
    onSuccess: (updated) => {
      if (updated && activeBookingId) {
        queryClient.setQueryData(["org", organizationId, "booking-detail", activeBookingId], updated);
      }
      toast.success("Đã mở lại trạng thái Đang thực hiện.");
      refreshAll();
    },
    onError: (err) =>
      handleBookingConflict(err, "Không thể tiếp tục từ trạng thái chờ linh kiện."),
  });

  const timeline = buildCaseTimeline(serviceCase, activeBooking?.status);
  const ownerLabel = resolveCaseOwnerLabel(
    serviceCase,
    activeBooking?.status,
    activeBooking?.pendingRescheduleBy
  );
  const surveyRecorded =
    Boolean(diagnosticBooking && hasRecordedOnsiteSurvey(diagnosticBooking, organizationId));

  // Resolve single authoritative Primary Action + contextual Secondary actions
  const bookingSummaryForAssign = activeBooking
    ? toSummaryBooking(activeBooking)
    : serviceCase.bookings.find((b) => b.id === activeBookingId) ?? null;
  const assignKind = bookingSummaryForAssign
    ? bookingAssignmentAction(bookingSummaryForAssign)
    : null;
  const assignLabel =
    assignKind === "replace"
      ? "Đổi kỹ thuật viên"
      : assignKind === "reassign"
        ? "Điều phối lại kỹ thuật viên"
        : "Điều phối kỹ thuật viên";

  const pendingPartsCount = (partsRequestsQuery.data ?? []).filter(
    (p) => p.status === "PENDING_PROVIDER_APPROVAL"
  ).length;
  const partsReviewLabel =
    pendingPartsCount > 0 ? `Duyệt linh kiện (${pendingPartsCount})` : "Duyệt linh kiện";
  const canManageBookingParts = Boolean(activeBooking && PARTS_ACTIVE_STATUSES.has(activeBooking.status));

  let primaryBtn: { label: string; icon?: React.ReactNode; onClick: () => void; disabled?: boolean } | null =
    null;
  let waitingMessage: string | null = null;

  if (request?.status === "AWAITING_PROVIDER" && !acceptedLocally) {
    primaryBtn = {
      label: request.priceType === "FIXED" ? "Nhận việc theo giá cố định" : "Tiếp nhận yêu cầu",
      icon: <CheckCircle2 className="h-4 w-4" />,
      disabled: acceptMutation.isPending,
      onClick: () => {
        if (request.priceType === "FIXED") {
          if (request.agreedFixedPrice && request.agreedFixedPrice > 0) {
            acceptMutation.mutate({ agreedFixedPrice: 0 });
          } else {
            setOverlay({ kind: "ACCEPT_FIXED" });
          }
        } else {
          acceptMutation.mutate({});
        }
      },
    };
  } else if (request?.status === "AWAITING_PROVIDER" && acceptedLocally) {
    waitingMessage = "Đã tiếp nhận yêu cầu — đang đồng bộ bước tiếp theo (điều phối khảo sát / báo giá)...";
  } else if (
    request &&
    (request.status === "AWAITING_QUOTATION" ||
      (request.status === "DIAGNOSTIC_BOOKED" && surveyRecorded))
  ) {
    primaryBtn = {
      label: "Phát hành báo giá",
      icon: <FileText className="h-4 w-4" />,
      onClick: () => setOverlay({ kind: "QUOTE", mode: "ISSUE", surveyReport: diagnosticBooking }),
    };
  } else if (request?.status === "QUOTATION_SENT") {
    waitingMessage = "Đã gửi báo giá — đang chờ khách hàng duyệt hoặc từ chối.";
  } else if (canRescheduleBooking(activeBooking) && activeBooking?.pendingRescheduleBy === "CUSTOMER") {
    primaryBtn = {
      label: "Xác nhận đổi lịch từ khách",
      icon: <CalendarClock className="h-4 w-4" />,
      disabled: confirmRescheduleMutation.isPending,
      onClick: () =>
        confirmRescheduleMutation.mutate({
          bookingId: activeBooking.id,
          version: activeBooking.version ?? 0,
          approved: true,
        }),
    };
  } else if (assignKind && bookingSummaryForAssign) {
    primaryBtn = {
      label:
        activeBooking?.purpose === "DIAGNOSTIC" && !activeBooking.assignedTechnicianId
          ? "Điều phối KTV khảo sát"
          : assignLabel,
      icon: <UserCheck className="h-4 w-4" />,
      onClick: () => setOverlay({ kind: "ASSIGN", booking: bookingSummaryForAssign }),
    };
  } else if (activeBooking?.status === "WAITING_FOR_PARTS" && pendingPartsCount > 0) {
    primaryBtn = {
      label: partsReviewLabel,
      icon: <PackageCheck className="h-4 w-4" />,
      onClick: () => setOverlay({ kind: "PARTS", bookingId: activeBooking.id }),
    };
  } else if (activeBooking && canIssueRevisedQuotation(activeBooking) && activeBooking.status === "WAITING_FOR_PARTS") {
    primaryBtn = {
      label: "Gửi báo giá phát sinh",
      icon: <FileText className="h-4 w-4" />,
      onClick: () => setOverlay({ kind: "QUOTE", mode: "REVISE", surveyReport: null }),
    };
  } else if (activeBooking?.status === "WAITING_FOR_PARTS") {
    primaryBtn = {
      label: "Tiếp tục thực hiện",
      icon: <Play className="h-4 w-4" />,
      disabled: resumeFromPartsMutation.isPending,
      onClick: () =>
        resumeFromPartsMutation.mutate({
          bookingId: activeBooking.id,
          version: activeBooking.version ?? undefined,
          note: "Đơn vị mở lại ca sau khi sẵn sàng linh kiện",
        }),
    };
  } else if (activeBooking?.status === "DISPUTED") {
    primaryBtn = {
      label: "Phản hồi tranh chấp",
      icon: <Scale className="h-4 w-4" />,
      onClick: () => setOverlay({ kind: "DISPUTE", bookingId: activeBooking.id }),
    };
  } else if (activeBooking && ["IN_PROGRESS", "REVISION_REQUESTED"].includes(activeBooking.status)) {
    primaryBtn = {
      label: partsReviewLabel,
      icon: <PackageCheck className="h-4 w-4" />,
      onClick: () => setOverlay({ kind: "PARTS", bookingId: activeBooking.id }),
    };
  } else if (activeBooking && !TERMINAL.has(activeBooking.status)) {
    waitingMessage = ownerLabel;
  }

  const caseTitle = request
    ? getServiceCategoryLabel(request.serviceCategory, categoryLookup)
    : formatBookingServiceName(activeBooking?.serviceName ?? serviceCase.bookings[0]?.serviceName ?? "Dịch vụ", categoryLookup);

  const pseudoRequestForRevisedQuote: OrgServiceRequestItem = request ?? {
    id: activeBooking?.id ?? "",
    requesterProfileId: activeBooking?.requesterProfileId ?? "",
    requestType: "PAID_REPAIR",
    serviceCategory: activeBooking?.serviceName ?? "REPAIR",
    priceType: "QUOTE_REQUIRED",
    requiresOnsiteSurvey: false,
    inspectionFee: 0,
    preferredStart: activeBooking?.preferredStart ?? new Date().toISOString(),
    address: activeBooking?.address ?? "",
    status: "BOOKED",
    repairBookingId: activeBooking?.id ?? null,
    createdAt: activeBooking?.createdAt ?? new Date().toISOString(),
  };

  return (
    <div className="min-w-0 space-y-5">
      {onBackToList ? (
        <Button type="button" variant="outline" size="sm" className="xl:hidden" onClick={onBackToList}>
          <ArrowLeft className="h-4 w-4" />
          Danh sách hồ sơ
        </Button>
      ) : null}

      {/* Header */}
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border pb-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-foreground">{caseTitle}</h2>
            <span className="font-mono text-xs text-muted-foreground">
              #{formatShortId(request?.id ?? activeBookingId ?? "")}
            </span>
            {request ? (
              <Badge variant="outline">
                {request.priceType === "FIXED" ? "Giá cố định" : "Cần báo giá"}
              </Badge>
            ) : null}
          </div>
          <p className="text-sm text-foreground">
            {request?.requesterName ?? activeBooking?.requesterName ?? "Khách hàng"} ·{" "}
            <span className="text-muted-foreground">
              {request?.address ?? activeBooking?.address ?? "Chưa có địa chỉ"}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{ownerLabel}</Badge>
          {activeBooking ? (
            <StatusBadge status={activeBooking.status} domain="booking" />
          ) : request ? (
            <Badge variant="outline">
              {REQUEST_STATUSES[request.status as keyof typeof REQUEST_STATUSES] ?? request.status}
            </Badge>
          ) : null}
        </div>
      </header>

      {/* Lifecycle Timeline */}
      <nav aria-label="Tiến trình hồ sơ" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {timeline.map((step) => (
          <div
            key={step.id}
            className={cn(
              "rounded-lg border px-3 py-2 text-xs transition-colors",
              step.state === "done" && "border-primary/30 bg-accent/60 text-foreground",
              step.state === "current" && "border-primary bg-primary/10 font-semibold text-primary",
              step.state === "terminated" && "border-destructive/40 bg-destructive/10 text-destructive-text",
              step.state === "upcoming" && "border-border bg-card text-muted-foreground"
            )}
          >
            {step.label}
          </div>
        ))}
      </nav>

      {/* Primary Action Bar */}
      <section className="rounded-xl border border-primary/25 bg-accent/35 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-muted-foreground">Hành động tiếp theo</p>
            <p className="text-sm font-medium text-foreground">
              {waitingMessage ?? ownerLabel}
            </p>
          </div>
          {primaryBtn ? (
            <Button type="button" disabled={primaryBtn.disabled} onClick={primaryBtn.onClick}>
              {primaryBtn.icon}
              {primaryBtn.label}
            </Button>
          ) : null}
        </div>

        {/* Contextual Secondary Actions */}
        <div className="flex flex-wrap gap-2">
          {request?.status === "AWAITING_PROVIDER" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOverlay({ kind: "REJECT_REQUEST" })}
            >
              <XCircle className="h-3.5 w-3.5" />
              Từ chối yêu cầu
            </Button>
          ) : null}

          {activeBooking &&
          canIssueRevisedQuotation(activeBooking) &&
          primaryBtn?.label !== "Gửi báo giá phát sinh" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOverlay({ kind: "QUOTE", mode: "REVISE", surveyReport: null })}
            >
              <FileText className="h-3.5 w-3.5" />
              Báo giá phát sinh
            </Button>
          ) : null}

          {activeBooking && canManageBookingParts && primaryBtn?.label !== partsReviewLabel ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOverlay({ kind: "PARTS", bookingId: activeBooking.id })}
            >
              <PackageCheck className="h-3.5 w-3.5" />
              {partsReviewLabel}
            </Button>
          ) : null}

          {activeBooking?.status === "WAITING_FOR_PARTS" && primaryBtn?.label !== "Tiếp tục thực hiện" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={resumeFromPartsMutation.isPending}
              onClick={() =>
                resumeFromPartsMutation.mutate({
                  bookingId: activeBooking.id,
                  version: activeBooking.version ?? undefined,
                  note: "Đơn vị mở lại ca sau khi sẵn sàng linh kiện",
                })
              }
            >
              <Play className="h-3.5 w-3.5" />
              Tiếp tục thực hiện
            </Button>
          ) : null}

          {paymentTargetId &&
          (!PAYMENT_CLOSED.has(activeBooking?.status ?? "") ||
            (paymentSummaryQuery.data?.collected ?? 0) > 0) ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setOverlay({ kind: "PAYMENT", bookingId: paymentTargetId })}
            >
              <Receipt className="h-3.5 w-3.5" />
              Thanh toán
            </Button>
          ) : null}

          {canRescheduleBooking(activeBooking) &&
          activeBooking?.pendingRescheduleBy === "CUSTOMER" ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={confirmRescheduleMutation.isPending}
              onClick={() =>
                confirmRescheduleMutation.mutate({
                  bookingId: activeBooking.id,
                  version: activeBooking.version ?? 0,
                  approved: false,
                })
              }
            >
              Từ chối đổi lịch
            </Button>
          ) : null}

          {canRescheduleBooking(activeBooking) &&
          activeBooking &&
          (activeBooking.rescheduleCount ?? 0) < 2 &&
          !activeBooking.pendingRescheduleStart ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setRescheduleStart(toDatetimeLocalValue(activeBooking.preferredStart));
                setRescheduleEnd(toDatetimeLocalValue(activeBooking.preferredEnd));
                setRescheduleReason("");
                setOverlay({ kind: "RESCHEDULE", booking: activeBooking });
              }}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              Đổi lịch hẹn
            </Button>
          ) : null}

          {canCancelBooking(activeBooking) && activeBooking ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setOverlay({ kind: "CANCEL_BOOKING", booking: activeBooking })}
            >
              Hủy lịch hẹn
            </Button>
          ) : null}
        </div>
      </section>

      {/* Linked Appointments + Detail */}
      {appointmentIds.length > 0 ? (
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-foreground">Lịch hẹn & Thực hiện</h3>
            {appointmentIds.length > 1 ? (
              <div className="flex flex-wrap gap-1.5">
                {appointmentIds.map((id) => {
                  const label =
                    id === request?.diagnosticBookingId
                      ? "Khảo sát"
                      : id === request?.repairBookingId
                        ? "Sửa chữa"
                        : "Lịch hẹn";
                  return (
                    <Button
                      key={id}
                      type="button"
                      size="sm"
                      variant={activeBookingId === id ? "default" : "outline"}
                      onClick={() => onSelectBooking(id)}
                    >
                      {label} · #{formatShortId(id)}
                    </Button>
                  );
                })}
              </div>
            ) : null}
          </div>

          {bookingDetailQuery.isLoading ? (
            <div className="space-y-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
            </div>
          ) : activeBooking ? (
            <div className="space-y-4 text-sm">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Khung giờ hẹn</p>
                  <p className="font-medium text-foreground">
                    {formatBookingTime(activeBooking.preferredStart, activeBooking.preferredEnd)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Kỹ thuật viên phụ trách</p>
                  {activeBooking.assignedTechnicianId ? (
                    <Link
                      href={`/org/workforce?techId=${activeBooking.assignedTechnicianId}`}
                      className="font-medium text-primary hover:underline"
                    >
                      {activeBooking.assignedTechnicianName ?? "Xem hồ sơ kỹ thuật viên"}
                    </Link>
                  ) : (
                    <p className="text-muted-foreground">Chưa phân công</p>
                  )}
                </div>
              </div>

              {activeBooking.pendingRescheduleStart ? (
                <div className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-xs">
                  Đang chờ xác nhận đổi lịch sang{" "}
                  <span className="font-semibold">
                    {formatBookingTime(activeBooking.pendingRescheduleStart, activeBooking.pendingRescheduleEnd)}
                  </span>{" "}
                  ({activeBooking.pendingRescheduleBy === "CUSTOMER" ? "Khách đề xuất" : "Tổ chức đề xuất"}).
                </div>
              ) : null}

              {activeBooking.workUpdates?.length ? (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-medium text-muted-foreground">Nhật ký & Bằng chứng hiện trường</p>
                  <ul className="space-y-2.5">
                    {activeBooking.workUpdates.map((wu) => (
                      <li key={wu.id} className="space-y-1.5 text-xs">
                        <div className="flex items-start gap-2">
                          <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <div>
                            <StatusBadge status={wu.kind} />
                            {wu.note ? <span className="text-muted-foreground"> — {wu.note}</span> : null}
                            <span className="ml-2 text-muted-foreground">{formatDateTime(wu.createdAt)}</span>
                          </div>
                        </div>
                        {wu.evidence?.length ? (
                          <div className="flex flex-wrap gap-2 pl-5">
                            {wu.evidence.map((ev) => {
                              const url = normalizeMediaUrl(ev.signedUrl ?? "");
                              if (!url) return null;
                              return (
                                <a
                                  key={ev.id}
                                  href={url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-2 py-1 text-xs hover:bg-muted"
                                >
                                  {"Ảnh bằng chứng"}
                                </a>
                              );
                            })}
                          </div>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {activeBooking.completionSummary?.trim() ? (
                <div className="rounded-lg border border-border bg-muted/30 p-3">
                  <p className="text-xs font-medium text-muted-foreground">Tóm tắt hoàn thành</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-foreground">
                    {activeBooking.completionSummary}
                  </p>
                </div>
              ) : null}

              <div className="space-y-2 border-t border-border pt-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-medium text-muted-foreground">Yêu cầu linh kiện phát sinh</p>
                  {canManageBookingParts ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setOverlay({ kind: "PARTS", bookingId: activeBooking.id })}
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      {partsReviewLabel}
                    </Button>
                  ) : null}
                </div>
                {partsRequestsQuery.isLoading ? (
                  <div className="space-y-2" aria-label="Đang tải yêu cầu linh kiện">
                    <Skeleton className="h-4 w-2/3" />
                  </div>
                ) : partsRequestsQuery.data?.length ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {partsRequestsQuery.data.map((req) => (
                      <li key={req.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-foreground">{req.partName}</span>
                          <Badge variant={req.status === "PENDING_PROVIDER_APPROVAL" ? "secondary" : "outline"}>
                            {PARTS_REQUEST_STATUS_LABELS[req.status] ?? req.status}
                          </Badge>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                          SL {req.quantity} · {PART_SOURCE_LABELS[req.partSource] ?? req.partSource}
                        </p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          Giá nhập: {req.costPrice != null ? formatVnd(req.costPrice) : "—"} · Giá bán:{" "}
                          {req.unitPrice != null ? formatVnd(req.unitPrice) : "—"}
                        </p>
                        {req.refusalReason ? (
                          <p className="mt-1 text-xs text-destructive-text">Lý do: {req.refusalReason}</p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">Chưa có yêu cầu linh kiện nào.</p>
                )}
              </div>

              <div className="space-y-2 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">Vật tư đã sử dụng thực tế</p>
                {partsUsageQuery.isLoading ? (
                  <div className="space-y-2" aria-label="Đang tải vật tư thực tế">
                    <Skeleton className="h-4 w-2/3" />
                    <Skeleton className="h-4 w-1/2" />
                  </div>
                ) : partsUsageQuery.isError ? (
                  <div className="flex flex-wrap items-center justify-between gap-2" role="alert">
                    <p className="text-xs text-destructive">Không tải được vật tư đã sử dụng.</p>
                    <Button type="button" size="sm" variant="outline" onClick={() => void partsUsageQuery.refetch()}>
                      Thử lại
                    </Button>
                  </div>
                ) : partsUsageQuery.data?.length ? (
                  <ul className="grid gap-2 sm:grid-cols-2">
                    {partsUsageQuery.data.map((part) => (
                      <li key={part.id} className="rounded-lg border border-border bg-card p-3 text-sm">
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-medium text-foreground">{part.partName}</span>
                          <Badge variant="outline">SL {part.quantity}</Badge>
                        </div>
                        {part.partCode ? <p className="mt-1 text-xs text-muted-foreground">Mã: {part.partCode}</p> : null}
                        {part.orderLineId ? (
                          <p className="mt-1 font-mono text-xs text-muted-foreground">
                            Đơn linh kiện: #{formatShortId(part.orderLineId)}
                          </p>
                        ) : null}
                        <p className="mt-1 text-xs text-muted-foreground">
                          Đơn giá ghi nhận: {formatVnd(part.unitPrice)}
                        </p>
                        {part.partsWarrantyStatus ? (
                          <p className="mt-1 text-xs text-muted-foreground">
                            Bảo hành linh kiện: {part.partsWarrantyStatus}
                            {part.warrantyIssuer ? ` · ${part.warrantyIssuer}` : ""}
                          </p>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-muted-foreground">Chưa có vật tư thực tế được ghi nhận cho Booking này.</p>
                )}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Financial & Issue Summary */}
      <section className="grid gap-4 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
        <div className="space-y-2 text-sm">
          <p className="text-xs text-muted-foreground">Mô tả sự cố / Yêu cầu</p>
          <p className="text-foreground">
            {request?.issueDescription?.trim() || activeBooking?.notes?.trim() || "Không có ghi chú thêm từ khách hàng."}
          </p>
          {(() => {
            const requestMedia = request?.issueMediaIds ?? [];
            const bookingMedia = activeBooking?.issueMediaIds ?? [];
            const source = requestMedia.length > 0 && request?.id
              ? { kind: "request" as const, id: request.id, mediaIds: requestMedia }
              : bookingMedia.length > 0 && activeBooking?.id
                ? { kind: "booking" as const, id: activeBooking.id, mediaIds: bookingMedia }
                : null;
            if (!source) return null;
            return (
              <div className="space-y-1.5 pt-1">
                <p className="text-xs text-muted-foreground">
                  Ảnh sự cố khách hàng ({source.mediaIds.length})
                </p>
                <div className="flex flex-wrap gap-2">
                  {source.mediaIds.map((mediaId, index) => (
                    <button
                      key={mediaId}
                      type="button"
                      className="rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-muted"
                      onClick={async () => {
                        try {
                          const res = source.kind === "request"
                            ? await orgOpsHttpApi.resolveServiceRequestIssueMediaUrl(organizationId, source.id, mediaId)
                            : await orgOpsHttpApi.resolveBookingIssueMediaUrl(organizationId, source.id, mediaId);
                          if (res?.url) {
                            window.open(res.url, "_blank", "noopener,noreferrer");
                          }
                        } catch {
                          toast.error("Không thể mở ảnh sự cố lúc này.");
                        }
                      }}
                    >
                      Xem ảnh #{index + 1}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}
        </div>
        <div className="space-y-1 text-sm">
          <p className="text-xs text-muted-foreground">Tài chính & Thanh toán</p>
          {paymentSummaryQuery.data ? (
            <p className="font-medium tabular-nums text-foreground">
              Tổng dự kiến: {formatVnd(paymentSummaryQuery.data.expected)} · Đã thu:{" "}
              {formatVnd(paymentSummaryQuery.data.collected)} · Còn lại:{" "}
              {formatVnd(paymentSummaryQuery.data.outstanding)}
            </p>
          ) : (
            <p className="font-medium tabular-nums text-foreground">
              {request?.agreedFixedPrice
                ? `Giá cố định: ${formatVnd(request.agreedFixedPrice)}`
                : request?.inspectionFee
                  ? `Phí khảo sát: ${formatVnd(request.inspectionFee)}`
                  : "Chờ cập nhật báo giá"}
            </p>
          )}
        </div>
      </section>

      {/* Single Active Overlay Slot */}
      {overlay.kind === "ACCEPT_FIXED" ? (
        <FormDrawer
          open
          onClose={() => setOverlay({ kind: "NONE" })}
          title="Xác nhận giá cố định"
          description="Nhập giá dịch vụ cố định (VNĐ) trước khi tiếp nhận."
          submitLabel="Tiếp nhận yêu cầu"
          saving={acceptMutation.isPending}
          onSubmit={(e) => {
            e.preventDefault();
            const val = Number(fixedPriceInput);
            if (!Number.isFinite(val) || val <= 0) {
              toast.error("Vui lòng nhập giá hợp lệ (> 0 VNĐ).");
              return;
            }
            acceptMutation.mutate({ agreedFixedPrice: val });
          }}
        >
          <FormField label="Giá dịch vụ cố định (VNĐ)" required>
            <Input
              type="number"
              min={1000}
              value={fixedPriceInput}
              onChange={(e) => setFixedPriceInput(e.target.value)}
            />
          </FormField>
        </FormDrawer>
      ) : null}

      {overlay.kind === "REJECT_REQUEST" ? (
        <FormDrawer
          open
          onClose={() => setOverlay({ kind: "NONE" })}
          title="Từ chối yêu cầu dịch vụ"
          submitLabel="Xác nhận từ chối"
          saving={rejectMutation.isPending}
          onSubmit={(e) => {
            e.preventDefault();
            if (!rejectReason.trim()) {
              toast.error("Vui lòng nhập lý do từ chối.");
              return;
            }
            rejectMutation.mutate(rejectReason.trim());
          }}
        >
          <FormField label="Lý do từ chối" required>
            <Textarea
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Ví dụ: Ngoài khu vực phục vụ hoặc kín lịch kỹ thuật viên"
            />
          </FormField>
        </FormDrawer>
      ) : null}

      {overlay.kind === "QUOTE" ? (
        <OrgQuotationDrawer
          organizationId={organizationId}
          quoteTarget={overlay.mode === "ISSUE" ? request : null}
          revisedBookingTarget={
            overlay.mode === "REVISE"
              ? { request: pseudoRequestForRevisedQuote, agreedPrice: activeBooking?.quotedPrice ?? 0 }
              : null
          }
          surveyReport={overlay.surveyReport}
          onClose={() => setOverlay({ kind: "NONE" })}
          onOpenPayment={(bookingId) => setOverlay({ kind: "PAYMENT", bookingId })}
          onIssued={() => {
            setOverlay({ kind: "NONE" });
            refreshAll();
          }}
        />
      ) : null}

      <OrgBookingAssignDialog
        organizationId={organizationId}
        assignTarget={overlay.kind === "ASSIGN" ? overlay.booking : null}
        onClose={() => setOverlay({ kind: "NONE" })}
        onAssigned={() => {
          setOverlay({ kind: "NONE" });
          refreshAll();
        }}
      />

      {overlay.kind === "PAYMENT" ? (
        <OrgBookingPaymentsDrawer
          key={overlay.bookingId}
          organizationId={organizationId}
          bookingId={overlay.bookingId}
          bookingStatus={activeBooking?.status}
          onClose={() => {
            setOverlay({ kind: "NONE" });
            refreshAll();
          }}
        />
      ) : null}

      <OrgPartsReviewDrawer
        bookingId={overlay.kind === "PARTS" ? overlay.bookingId : null}
        open={overlay.kind === "PARTS"}
        onOpenChange={(open) => {
          if (!open) {
            setOverlay({ kind: "NONE" });
            refreshAll();
          }
        }}
      />

      <OrgDisputeResponseDrawer
        organizationId={organizationId}
        bookingId={overlay.kind === "DISPUTE" ? overlay.bookingId : null}
        open={overlay.kind === "DISPUTE"}
        onClose={() => setOverlay({ kind: "NONE" })}
        onSubmitted={() => {
          setOverlay({ kind: "NONE" });
          refreshAll();
        }}
      />

      <Dialog
        open={overlay.kind === "CANCEL_BOOKING"}
        onOpenChange={(open) => !open && setOverlay({ kind: "NONE" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận hủy lịch hẹn</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (overlay.kind !== "CANCEL_BOOKING") return;
              cancelBookingMutation.mutate({
                bookingId: overlay.booking.id,
                version: overlay.booking.version ?? 0,
                reason: cancelReason.trim() || "Tổ chức hủy lịch",
              });
            }}
          >
            <Textarea
              rows={3}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Nhập lý do hủy lịch..."
            />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOverlay({ kind: "NONE" })}>
                Đóng
              </Button>
              <Button type="submit" variant="destructive" disabled={cancelBookingMutation.isPending}>
                Xác nhận hủy
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={overlay.kind === "RESCHEDULE"}
        onOpenChange={(open) => !open && setOverlay({ kind: "NONE" })}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Đề xuất đổi lịch hẹn</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (overlay.kind !== "RESCHEDULE") return;
              if (!rescheduleStart || !rescheduleEnd) {
                toast.error("Vui lòng chọn đầy đủ thời gian bắt đầu và kết thúc.");
                return;
              }
              proposeRescheduleMutation.mutate({
                bookingId: overlay.booking.id,
                version: overlay.booking.version ?? 0,
                start: new Date(rescheduleStart).toISOString(),
                end: new Date(rescheduleEnd).toISOString(),
                reason: rescheduleReason.trim() || undefined,
              });
            }}
          >
            <FormField label="Bắt đầu mới" required>
              <Input
                type="datetime-local"
                value={rescheduleStart}
                onChange={(e) => setRescheduleStart(e.target.value)}
              />
            </FormField>
            <FormField label="Kết thúc mới" required>
              <Input
                type="datetime-local"
                value={rescheduleEnd}
                onChange={(e) => setRescheduleEnd(e.target.value)}
              />
            </FormField>
            <FormField label="Lý do đổi lịch">
              <Textarea
                rows={2}
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
              />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOverlay({ kind: "NONE" })}>
                Đóng
              </Button>
              <Button type="submit" disabled={proposeRescheduleMutation.isPending}>
                Gửi đề xuất
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

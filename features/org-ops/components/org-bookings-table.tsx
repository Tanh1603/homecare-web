"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { CalendarClock, Receipt, Eye, PackageCheck, Scale, UserCheck, X, XCircle } from "lucide-react";
import { toast } from "sonner";
import { OrgDisputeResponseDrawer } from "@/features/disputes/components/org-dispute-response-drawer";
import { OrgPartsReviewDrawer } from "@/features/warranties/components/org-parts-review-drawer";
import type { OrgBookingItem } from "../api/org-ops.adapter";
import {
  orgOpsHttpApi,
  type BookingDetailDto,
} from "../api/org-ops.http";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { ContextInspector } from "@/shared/ui/context-inspector";
import { DataTable, type DataTableColumn } from "@/shared/ui/data-table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { formatShortId, formatVnd } from "@/shared/lib/utils";
import { normalizeMediaUrl } from "@/shared/api/media-upload";
import { OrgBookingPaymentsDrawer } from "./org-booking-payments-drawer";
import {
  ALLOCATION_LABELS,
  assignmentUnavailableLabel,
  bookingAssignmentAction,
  formatBookingServiceName,
  formatBookingTime,
  OrgBookingAssignDialog,
  PURPOSE_LABELS,
  SAME_ORG_REASSIGN_STATUSES,
} from "./org-booking-assign-dialog";

export { assignmentUnavailableLabel, bookingAssignmentAction, formatBookingServiceName };

const CANCELLABLE_BOOKING_STATUSES = new Set(["REQUESTED", "ASSIGNED"]);
const RESCHEDULABLE_BOOKING_STATUSES = new Set([
  "REQUESTED",
  "ASSIGNED",
  "WAITING_FOR_PARTS",
]);

const WORK_UPDATE_LABELS: Readonly<Record<string, string>> = {
  ARRIVED: "Đã đến nơi",
  DIAGNOSED: "Đã khảo sát",
  STARTED: "Đã bắt đầu",
  IN_PROGRESS: "Đang thực hiện",
  NOTE: "Ghi chú",
  COMPLETED: "Đã hoàn thành",
};

const EXTRA_COST_LABELS: Readonly<Record<string, string>> = {
  PENDING: "Chờ duyệt",
  PENDING_APPROVAL: "Chờ duyệt",
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  EXPIRED: "Hết hạn",
};

export function OrgBookingsTable({
  organizationId,
  initialBookings,
  selectedBookingId = null,
  onSelectBooking,
  splitPane = false,
}: {
  organizationId: string;
  initialBookings: OrgBookingItem[];
  selectedBookingId?: string | null;
  onSelectBooking?: (bookingId: string | null) => void;
  splitPane?: boolean;
}) {
  const router = useRouter();

  const [bookings, setBookings] =
    React.useState<OrgBookingItem[]>(initialBookings);
  const [paymentBookingId, setPaymentBookingId] = React.useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<OrgBookingItem | null>(
    null
  );
  const [reason, setReason] = React.useState("");
  const [rescheduleTarget, setRescheduleTarget] =
    React.useState<OrgBookingItem | null>(null);
  const [rescheduleStart, setRescheduleStart] = React.useState("");
  const [rescheduleEnd, setRescheduleEnd] = React.useState("");
  const [rescheduleReason, setRescheduleReason] = React.useState("");

  const [assignTarget, setAssignTarget] =
    React.useState<OrgBookingItem | null>(null);

  const [detailTarget, setDetailTarget] =
    React.useState<BookingDetailDto | null>(null);
  const [disputeBookingId, setDisputeBookingId] = React.useState<string | null>(
    null
  );
  const [partsBookingId, setPartsBookingId] = React.useState<string | null>(
    null
  );
  const [isDesktopSplit, setIsDesktopSplit] = React.useState(false);
  const lastFetchedIdRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    const mq = window.matchMedia("(min-width: 1280px)");
    const sync = () => setIsDesktopSplit(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const detailMutation = useMutation({
    mutationFn: (bookingId: string) =>
      orgOpsHttpApi.getBooking(organizationId, bookingId),
    onSuccess: (detail) => {
      setDetailTarget(detail);
    },
    onError: (err) => {
      toast.error(
        err instanceof Error ? err.message : "Không thể tải chi tiết lịch hẹn"
      );
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (vars: { target: OrgBookingItem; reason: string }) =>
      orgOpsHttpApi.cancelBooking(
        organizationId,
        vars.target.id,
        vars.target.version,
        vars.reason
      ),
    onSuccess: (updated, vars) => {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === vars.target.id
            ? { ...b, status: updated.status ?? "CANCELLED" }
            : b
        )
      );
      toast.success("Đã hủy lịch hẹn");
      setCancelTarget(null);
      setReason("");
      router.refresh();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể hủy lịch hẹn");
    },
  });

  const rescheduleMutation = useMutation({
    mutationFn: (vars: {
      target: OrgBookingItem;
      preferredStart: string;
      preferredEnd: string;
      reason: string;
    }) =>
      orgOpsHttpApi.requestReschedule(
        organizationId,
        vars.target.id,
        vars.target.version,
        {
          preferredStart: vars.preferredStart,
          preferredEnd: vars.preferredEnd,
          reason: vars.reason,
        }
      ),
    onSuccess: (updated, vars) => {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === vars.target.id
            ? {
                ...b,
                pendingRescheduleStart: updated.pendingRescheduleStart ?? vars.preferredStart,
                pendingRescheduleEnd: updated.pendingRescheduleEnd ?? vars.preferredEnd,
                pendingRescheduleBy: updated.pendingRescheduleBy ?? "PROVIDER",
                pendingRescheduleReason: updated.pendingRescheduleReason ?? (vars.reason || null),
                version: updated.version ?? b.version,
              }
            : b
        )
      );
      toast.success("Đã gửi đề xuất đổi lịch hẹn");
      setRescheduleTarget(null);
      setRescheduleReason("");
      router.refresh();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể gửi đề xuất đổi lịch");
    },
  });

  const confirmRescheduleMutation = useMutation({
    mutationFn: (vars: {
      bookingId: string;
      version?: number;
      approved: boolean;
      reason?: string;
    }) =>
      orgOpsHttpApi.confirmReschedule(
        organizationId,
        vars.bookingId,
        vars.version,
        { approved: vars.approved, reason: vars.reason }
      ),
    onSuccess: (updated, vars) => {
      setDetailTarget(updated);
      setBookings((prev) =>
        prev.map((b) =>
          b.id === vars.bookingId
            ? {
                ...b,
                status: updated.status,
                scheduledAt: updated.preferredStart ?? b.scheduledAt,
                scheduledEnd: updated.preferredEnd ?? b.scheduledEnd,
                rescheduleCount: updated.rescheduleCount ?? b.rescheduleCount,
                pendingRescheduleStart: updated.pendingRescheduleStart ?? null,
                pendingRescheduleEnd: updated.pendingRescheduleEnd ?? null,
                pendingRescheduleBy: updated.pendingRescheduleBy ?? null,
                pendingRescheduleReason: updated.pendingRescheduleReason ?? null,
                version: updated.version ?? b.version,
              }
            : b
        )
      );
      toast.success(vars.approved ? "Đã chấp nhận đổi lịch hẹn" : "Đã từ chối đề xuất đổi lịch");
      router.refresh();
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể xử lý đề xuất đổi lịch");
    },
  });

  const busyId = cancelMutation.isPending
    ? cancelMutation.variables?.target.id ?? null
    : null;
  const loadingDetail = detailMutation.isPending;

  const openAssignDialog = React.useCallback(
    (b: OrgBookingItem) => {
      setAssignTarget(b);
    },
    []
  );

  const openDetail = React.useCallback(
    (b: OrgBookingItem) => {
      lastFetchedIdRef.current = b.id;
      onSelectBooking?.(b.id);
      setDetailTarget({
        id: b.id,
        requesterProfileId: "",
        requesterName: b.customerName,
        serviceName: b.serviceName,
        purpose: b.purpose,
        assignedTechnicianName: b.technicianName,
        assignedTechnicianId: b.technicianId,
        address: b.address ?? "",
        addressSnapshot: b.addressSnapshot ?? null,
        status: b.status,
        allocationStatus: b.allocationStatus ?? "",
        quotedPrice: b.totalAmount,
        preferredStart: b.scheduledAt,
        preferredEnd: b.scheduledEnd,
        rescheduleCount: b.rescheduleCount,
        pendingRescheduleStart: b.pendingRescheduleStart ?? null,
        pendingRescheduleEnd: b.pendingRescheduleEnd ?? null,
        pendingRescheduleBy: b.pendingRescheduleBy ?? null,
        pendingRescheduleReason: b.pendingRescheduleReason ?? null,
        createdAt: b.createdAt,
        version: b.version,
        workUpdates: [],
      });
      detailMutation.mutate(b.id);
    },
    [detailMutation, onSelectBooking]
  );

  const closeDetail = React.useCallback(() => {
    lastFetchedIdRef.current = null;
    setDetailTarget(null);
    onSelectBooking?.(null);
  }, [onSelectBooking]);

  React.useEffect(() => {
    if (!selectedBookingId) {
      if (splitPane) {
        lastFetchedIdRef.current = null;
        setDetailTarget(null);
      }
      return;
    }
    if (lastFetchedIdRef.current === selectedBookingId) return;
    lastFetchedIdRef.current = selectedBookingId;
    const match = bookings.find((b) => b.id === selectedBookingId);
    if (match) {
      openDetail(match);
    } else {
      detailMutation.mutate(selectedBookingId);
    }
  }, [selectedBookingId, splitPane, bookings, openDetail, detailMutation]);

  function toDatetimeLocalValue(iso?: string | null): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget || rescheduleMutation.isPending) return;
    const startMs = Date.parse(rescheduleStart);
    const endMs = Date.parse(rescheduleEnd);
    if (!Number.isFinite(startMs) || startMs <= Date.now()) {
      toast.error("Thời gian bắt đầu phải ở trong tương lai.");
      return;
    }
    if (!Number.isFinite(endMs) || endMs <= startMs) {
      toast.error("Thời gian kết thúc phải sau thời gian bắt đầu.");
      return;
    }
    rescheduleMutation.mutate({
      target: rescheduleTarget,
      preferredStart: new Date(startMs).toISOString(),
      preferredEnd: new Date(endMs).toISOString(),
      reason: rescheduleReason,
    });
  }

  function handleCancelConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget) return;
    cancelMutation.mutate({ target: cancelTarget, reason });
  }

  const columns = React.useMemo<DataTableColumn<OrgBookingItem>[]>(
    () => [
      {
        accessorKey: "id",
        header: "Mã",
        cell: ({ row }) => {
          const b = row.original;
          const isSelected = detailTarget?.id === b.id;
          return (
            <button
              type="button"
              onClick={() => openDetail(b)}
              className={`font-mono text-xs underline-offset-2 hover:text-primary hover:underline ${
                isSelected ? "font-semibold text-primary underline" : ""
              }`}
              title={b.id}
            >
              #{formatShortId(b.id)}
            </button>
          );
        },
      },
      {
        accessorKey: "customerName",
        header: "Khách hàng",
        cell: ({ row }) => (
          <span className="font-medium">{row.original.customerName}</span>
        ),
      },
      {
        accessorKey: "serviceName",
        header: "Dịch vụ",
        cell: ({ row }) => formatBookingServiceName(row.original.serviceName),
      },
      {
        accessorKey: "purpose",
        header: "Loại lịch hẹn",
        cell: ({ row }) => {
          const b = row.original;
          return (
            <div className="flex flex-col items-start gap-1">
              <Badge variant={b.purpose === "INSTALLATION" ? "warning" : "secondary"}>
                {PURPOSE_LABELS[b.purpose ?? ""] ?? "Dịch vụ"}
              </Badge>
              {b.purpose === "INSTALLATION" && b.productReady !== undefined ? (
                <span className="text-xs text-muted-foreground">
                  {b.productReady ? "Sản phẩm đã giao" : "Chờ giao sản phẩm"}
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: "technicianName",
        header: "Kỹ thuật viên",
        cell: ({ row }) => (
          <span>{row.original.technicianName ??
            ALLOCATION_LABELS[row.original.allocationStatus ?? ""] ??
            "Chưa có thông tin"}</span>
        ),
      },
      {
        accessorKey: "scheduledAt",
        header: "Lịch hẹn",
        cell: ({ row }) => {
          const b = row.original;
          return (
            <div className="text-xs text-muted-foreground">
              <p>{formatBookingTime(b.scheduledAt, b.scheduledEnd)}</p>
            </div>
          );
        },
      },
      {
        accessorKey: "totalAmount",
        header: "Tổng tiền",
        cell: ({ row }) => <span>{formatVnd(row.original.totalAmount)}</span>,
      },
      {
        accessorKey: "status",
        header: "Trạng thái",
        cell: ({ row }) => (
          <StatusBadge status={row.original.status} domain="booking" />
        ),
      },
      {
        id: "actions",
        header: () => <div className="text-right">Thao tác</div>,
        cell: ({ row }) => {
          const b = row.original;
          const canAssign = Boolean(bookingAssignmentAction({
            ...b,
            assignedTechnicianId: b.technicianId,
          }));
          const canRespondDispute =
            b.status === "DISPUTED" || b.status === "ACCEPTED";
          const canReviewParts =
            SAME_ORG_REASSIGN_STATUSES.has(b.status) || b.status === "COMPLETED";
          const canReschedule =
            RESCHEDULABLE_BOOKING_STATUSES.has(b.status) &&
            (b.rescheduleCount ?? 0) < 2 &&
            !b.pendingRescheduleStart;
          const canCancel = CANCELLABLE_BOOKING_STATUSES.has(b.status);
          return (
            <div className="text-right">
              <RowActionsMenu
                ariaLabel={`Thao tác cho lịch hẹn #${formatShortId(b.id)}`}
                disabled={busyId === b.id}
                groups={[
                  {
                    id: "view",
                    items: [
                      {
                        id: "detail",
                        label: "Xem chi tiết",
                        icon: Eye,
                        onSelect: () => openDetail(b),
                      },
                      {
                        id: "payment",
                        label: "Thanh toán trực tiếp",
                        icon: Receipt,
                        onSelect: () => setPaymentBookingId(b.id),
                      },
                      {
                        id: "assign",
                        label:
                          b.status === "ASSIGNED" ||
                          SAME_ORG_REASSIGN_STATUSES.has(b.status)
                            ? "Đổi kỹ thuật viên"
                            : "Điều phối kỹ thuật viên",
                        icon: UserCheck,
                        hidden: !canAssign,
                        onSelect: () => openAssignDialog(b),
                      },
                      {
                        id: "parts-review",
                        label: "Duyệt linh kiện",
                        icon: PackageCheck,
                        hidden: !canReviewParts,
                        onSelect: () => setPartsBookingId(b.id),
                      },
                      {
                        id: "reschedule",
                        label: "Đề xuất đổi lịch",
                        icon: CalendarClock,
                        hidden: !canReschedule,
                        onSelect: () => {
                          setRescheduleTarget(b);
                          setRescheduleStart(toDatetimeLocalValue(b.scheduledAt));
                          setRescheduleEnd(toDatetimeLocalValue(b.scheduledEnd));
                          setRescheduleReason("");
                        },
                      },
                      {
                        id: "dispute-response",
                        label: "Phản hồi tranh chấp",
                        icon: Scale,
                        hidden: !canRespondDispute,
                        onSelect: () => setDisputeBookingId(b.id),
                      },
                    ],
                  },
                  {
                    id: "danger",
                    items: [
                      {
                        id: "cancel",
                        label: "Hủy lịch hẹn",
                        icon: XCircle,
                        destructive: true,
                        hidden: !canCancel,
                        onSelect: () => {
                          setCancelTarget(b);
                          setReason("");
                        },
                      },
                    ],
                  },
                ]}
              />
            </div>
          );
        },
      },
    ],
    [busyId, openAssignDialog, openDetail]
  );

  const detailBody = detailTarget ? (
    <div className="space-y-4 text-sm">
      {(() => {
        const currentSummary = bookings.find((x) => x.id === detailTarget.id);
        const canAssignNow = Boolean(
          bookingAssignmentAction({
            status: detailTarget.status,
            allocationStatus: detailTarget.allocationStatus,
            assignedTechnicianId: detailTarget.assignedTechnicianId,
          })
        );
        const canParts =
          SAME_ORG_REASSIGN_STATUSES.has(detailTarget.status) ||
          detailTarget.status === "COMPLETED";
        const canDispute =
          detailTarget.status === "DISPUTED" || detailTarget.status === "ACCEPTED";
        const hasPendingCustResched =
          RESCHEDULABLE_BOOKING_STATUSES.has(detailTarget.status) &&
          detailTarget.pendingRescheduleBy === "CUSTOMER";
        const itemForAction: OrgBookingItem = currentSummary ?? {
          id: detailTarget.id,
          customerName: detailTarget.requesterName ?? "Khách hàng",
          serviceName: detailTarget.serviceName ?? "Dịch vụ",
          purpose: detailTarget.purpose,
          technicianId: detailTarget.assignedTechnicianId ?? null,
          technicianName: detailTarget.assignedTechnicianName ?? null,
          address: detailTarget.address,
          addressSnapshot: detailTarget.addressSnapshot ?? null,
          status: detailTarget.status,
          allocationStatus: detailTarget.allocationStatus,
          totalAmount: detailTarget.quotedPrice,
          scheduledAt: detailTarget.preferredStart ?? null,
          scheduledEnd: detailTarget.preferredEnd,
          rescheduleCount: detailTarget.rescheduleCount,
          pendingRescheduleStart: detailTarget.pendingRescheduleStart,
          pendingRescheduleEnd: detailTarget.pendingRescheduleEnd,
          pendingRescheduleBy: detailTarget.pendingRescheduleBy,
          pendingRescheduleReason: detailTarget.pendingRescheduleReason,
          createdAt: detailTarget.createdAt,
          version: detailTarget.version,
        };
        const closeIfMobile = () => {
          if (!(splitPane && isDesktopSplit)) closeDetail();
        };

        return (
          <div className="rounded-lg border border-primary/25 bg-accent/35 p-3 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
              Thao tác tiếp theo
            </p>
            <div className="flex flex-wrap gap-2">
              {hasPendingCustResched ? (
                <Button
                  type="button"
                  size="sm"
                  disabled={confirmRescheduleMutation.isPending}
                  onClick={() =>
                    confirmRescheduleMutation.mutate({
                      bookingId: detailTarget.id,
                      version: detailTarget.version,
                      approved: true,
                    })
                  }
                >
                  Xác nhận đổi lịch từ khách
                </Button>
              ) : canAssignNow ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    closeIfMobile();
                    openAssignDialog(itemForAction);
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5" />
                  {detailTarget.assignedTechnicianId ? "Đổi kỹ thuật viên" : "Điều phối kỹ thuật viên"}
                </Button>
              ) : canParts ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    closeIfMobile();
                    setPartsBookingId(detailTarget.id);
                  }}
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  Duyệt linh kiện
                </Button>
              ) : canDispute ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    closeIfMobile();
                    setDisputeBookingId(detailTarget.id);
                  }}
                >
                  <Scale className="h-3.5 w-3.5" />
                  Phản hồi tranh chấp
                </Button>
              ) : (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    closeIfMobile();
                    setPaymentBookingId(detailTarget.id);
                  }}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Thanh toán trực tiếp
                </Button>
              )}

              {canAssignNow ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    closeIfMobile();
                    setPaymentBookingId(detailTarget.id);
                  }}
                >
                  <Receipt className="h-3.5 w-3.5" />
                  Thanh toán
                </Button>
              ) : null}

              {RESCHEDULABLE_BOOKING_STATUSES.has(detailTarget.status) &&
              (detailTarget.rescheduleCount ?? 0) < 2 &&
              !detailTarget.pendingRescheduleStart ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    closeIfMobile();
                    setRescheduleTarget(itemForAction);
                    setRescheduleStart(toDatetimeLocalValue(detailTarget.preferredStart));
                    setRescheduleEnd(toDatetimeLocalValue(detailTarget.preferredEnd));
                    setRescheduleReason("");
                  }}
                >
                  <CalendarClock className="h-3.5 w-3.5" />
                  Đổi lịch
                </Button>
              ) : null}

              {CANCELLABLE_BOOKING_STATUSES.has(detailTarget.status) ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="text-destructive"
                  onClick={() => {
                    closeIfMobile();
                    setCancelTarget(itemForAction);
                    setReason("");
                  }}
                >
                  <XCircle className="h-3.5 w-3.5" />
                  Hủy lịch
                </Button>
              ) : null}
            </div>
          </div>
        );
      })()}

      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <span className="text-xs text-muted-foreground">Khách hàng</span>
          <p className="font-medium">
            {detailTarget.requesterName || "Chưa có tên khách hàng"}
          </p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Kỹ thuật viên</span>
          {detailTarget.assignedTechnicianId ? (
            <p className="font-medium">
              <Link
                href={`/org/workforce?view=roster&techId=${encodeURIComponent(detailTarget.assignedTechnicianId)}`}
                className="text-primary hover:underline underline-offset-2"
              >
                {detailTarget.assignedTechnicianName ?? "Xem hồ sơ KTV"}
              </Link>
            </p>
          ) : (
            <p className="font-medium">
              {detailTarget.assignedTechnicianName ?? "Chưa phân công"}
            </p>
          )}
        </div>
        <div className="sm:col-span-2">
          <span className="text-xs text-muted-foreground">Địa chỉ</span>
          <div className="mt-1 rounded-lg border border-border/70 bg-muted/30 px-3 py-2">
            <p className="font-medium text-foreground">
              {detailTarget.address || "—"}
            </p>
            {detailTarget.addressSnapshot ? (
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <span className="font-medium text-foreground">
                  {[
                    detailTarget.addressSnapshot.recipientName,
                    detailTarget.addressSnapshot.phoneNumber,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {detailTarget.addressSnapshot.wardName ||
                detailTarget.addressSnapshot.provinceName ? (
                  <span className="inline-flex items-center rounded-md border border-border/60 bg-background px-2 py-0.5 text-[11px]">
                    {[
                      detailTarget.addressSnapshot.wardName,
                      detailTarget.addressSnapshot.provinceName,
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Báo giá / Dự kiến</span>
          <p className="font-medium">{formatVnd(detailTarget.quotedPrice)}</p>
        </div>
        <div>
          <span className="text-xs text-muted-foreground">Trạng thái</span>
          <div className="mt-0.5">
            <StatusBadge status={detailTarget.status} domain="booking" />
          </div>
        </div>
        {detailTarget.preferredStart ? (
          <div>
            <span className="text-xs text-muted-foreground">Lịch hẹn mong muốn</span>
            <p className="font-medium">
              {formatBookingTime(detailTarget.preferredStart, detailTarget.preferredEnd)}
            </p>
          </div>
        ) : null}
        {detailTarget.createdAt ? (
          <div>
            <span className="text-xs text-muted-foreground">Ngày tạo</span>
            <p className="font-medium">{formatBookingTime(detailTarget.createdAt)}</p>
          </div>
        ) : null}
      </div>

      {detailTarget.pendingRescheduleStart ? (
        <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-xs">
              {detailTarget.pendingRescheduleBy === "CUSTOMER"
                ? "Khách hàng đề xuất đổi lịch"
                : "Đề xuất đổi lịch đang chờ khách xác nhận"}
            </span>
            <Badge variant="outline">
              {formatBookingTime(
                detailTarget.pendingRescheduleStart,
                detailTarget.pendingRescheduleEnd
              )}
            </Badge>
          </div>
          {detailTarget.pendingRescheduleReason ? (
            <p className="text-xs text-muted-foreground">
              Lý do: {detailTarget.pendingRescheduleReason}
            </p>
          ) : null}
          {RESCHEDULABLE_BOOKING_STATUSES.has(detailTarget.status) &&
          detailTarget.pendingRescheduleBy === "CUSTOMER" ? (
            <div className="flex flex-wrap gap-2 pt-1">
              <Button
                type="button"
                size="sm"
                disabled={confirmRescheduleMutation.isPending}
                onClick={() =>
                  confirmRescheduleMutation.mutate({
                    bookingId: detailTarget.id,
                    version: detailTarget.version,
                    approved: true,
                  })
                }
              >
                Đồng ý đổi lịch
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={confirmRescheduleMutation.isPending}
                onClick={() =>
                  confirmRescheduleMutation.mutate({
                    bookingId: detailTarget.id,
                    version: detailTarget.version,
                    approved: false,
                    reason: "Đơn vị không sắp xếp được khung giờ này",
                  })
                }
              >
                Từ chối đổi lịch
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}

      <div className="space-y-2">
        <h3 className="font-semibold">Tiến độ &amp; minh chứng công việc</h3>
        {loadingDetail ? (
          <div
            className="space-y-2"
            role="status"
            aria-label="Đang tải tiến độ"
            aria-busy="true"
          >
            {[0, 1].map((row) => (
              <div key={row} className="space-y-3 rounded-lg border border-border p-3">
                <div className="flex items-center justify-between gap-3">
                  <Skeleton className="h-5 w-24 rounded-full" />
                  <Skeleton className="h-3 w-28" />
                </div>
                <Skeleton className="h-3 w-4/5" />
                <div className="flex gap-2">
                  <Skeleton className="h-16 w-16 rounded-md" />
                  <Skeleton className="h-16 w-16 rounded-md" />
                </div>
              </div>
            ))}
          </div>
        ) : (detailTarget.workUpdates?.length ?? 0) === 0 ? (
          <p className="text-xs text-muted-foreground">
            Chưa có cập nhật công việc nào.
          </p>
        ) : (
          <div className="space-y-2">
            {detailTarget.workUpdates?.map((wu) => (
              <div key={wu.id} className="rounded-lg border border-border p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="outline">
                      {WORK_UPDATE_LABELS[wu.kind] ?? "Cập nhật công việc"}
                    </Badge>
                    {wu.extraCost && wu.extraCost > 0 ? (
                      <Badge variant="warning">
                        {formatVnd(wu.extraCost)} · {EXTRA_COST_LABELS[wu.extraCostStatus ?? "PENDING"] ?? "Phát sinh"}
                      </Badge>
                    ) : null}
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {formatBookingTime(wu.createdAt)}
                  </span>
                </div>
                {wu.note ? (
                  <p className="text-xs text-muted-foreground">{wu.note}</p>
                ) : null}
                {wu.evidence && wu.evidence.length > 0 ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {wu.evidence.map((ev) => {
                      const mediaHref = ev.signedUrl ? normalizeMediaUrl(ev.signedUrl) : null;
                      return mediaHref ? (
                        <a
                          key={ev.id}
                          href={mediaHref}
                          target="_blank"
                          rel="noreferrer"
                          className="block rounded border border-border overflow-hidden hover:opacity-85"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={mediaHref}
                            alt="Minh chứng công việc"
                            className="h-16 w-16 object-cover"
                          />
                        </a>
                      ) : null;
                    })}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  ) : null;

  return (
    <>
      {paymentBookingId && <OrgBookingPaymentsDrawer key={paymentBookingId} organizationId={organizationId}
        bookingId={paymentBookingId} onClose={() => setPaymentBookingId(null)} />}
      <div
        className={
          splitPane && detailTarget
            ? "grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px] xl:items-start"
            : ""
        }
      >
        <DataTable
          hideSearch
          serverSide
          data={bookings}
          columns={columns}
          emptyMessage="Không có lịch hẹn phù hợp với trạng thái đã chọn."
        />
        {splitPane && isDesktopSplit && detailTarget ? (
          <aside className="rounded-xl border border-border bg-card p-5 shadow-2xs space-y-4 sticky top-4">
            <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Chi tiết lịch hẹn #{formatShortId(detailTarget.id)}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {formatBookingServiceName(detailTarget.serviceName)}
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Đóng chi tiết lịch hẹn"
                onClick={closeDetail}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
            {detailBody}
          </aside>
        ) : null}
      </div>

      <OrgDisputeResponseDrawer
        organizationId={organizationId}
        bookingId={disputeBookingId}
        open={Boolean(disputeBookingId)}
        onClose={() => setDisputeBookingId(null)}
        onSubmitted={() => router.refresh()}
      />

      <OrgPartsReviewDrawer
        bookingId={partsBookingId}
        open={Boolean(partsBookingId)}
        onOpenChange={(open) => {
          if (!open) setPartsBookingId(null);
        }}
      />

      <OrgBookingAssignDialog
        key={assignTarget?.id ?? "none"}
        organizationId={organizationId}
        assignTarget={assignTarget}
        onClose={() => setAssignTarget(null)}
        onAssigned={(updated, targetId, fallbackTechName) => {
          setBookings((prev) =>
            prev.map((b) =>
              b.id === targetId
                ? {
                    ...b,
                    status: updated.status,
                    allocationStatus: "allocationStatus" in updated && typeof updated.allocationStatus === "string"
                      ? updated.allocationStatus
                      : b.allocationStatus,
                    technicianId: updated.assignedTechnicianId ?? null,
                    technicianName: updated.assignedTechnicianName ?? fallbackTechName,
                    version: updated.version ?? b.version,
                  }
                : b
            )
          );
          if (detailTarget?.id === targetId) {
            detailMutation.mutate(targetId);
          }
          setAssignTarget(null);
          router.refresh();
        }}
      />

      {!(splitPane && isDesktopSplit) ? (
        <ContextInspector
          open={Boolean(detailTarget)}
          onClose={closeDetail}
          title={`Chi tiết lịch hẹn #${formatShortId(detailTarget?.id ?? "")}`}
          subtitle={detailTarget ? formatBookingServiceName(detailTarget.serviceName) : undefined}
          className="max-w-lg"
        >
          {detailBody}
        </ContextInspector>
      ) : null}

      <Dialog
        open={Boolean(cancelTarget)}
        onOpenChange={(open) => {
          if (!open) setCancelTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận hủy lịch hẹn</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCancelConfirm} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Hủy lịch hẹn{" "}
              <span className="font-medium text-foreground">
                {cancelTarget && formatBookingServiceName(cancelTarget.serviceName)}
              </span>{" "}
              của{" "}
              <span className="font-medium text-foreground">
                {cancelTarget?.customerName}
              </span>
              .
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="booking-cancel-reason">Lý do hủy</Label>
              <Input
                id="booking-cancel-reason"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="VD: Khách đổi lịch / thiếu nhân sự..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCancelTarget(null)}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                variant="destructive"
                disabled={Boolean(busyId)}
              >
                {busyId ? "Đang xử lý..." : "Xác nhận hủy"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(rescheduleTarget)}
        onOpenChange={(open) => {
          if (!open && !rescheduleMutation.isPending) setRescheduleTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Đề xuất đổi lịch hẹn</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRescheduleSubmit} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Gửi đề xuất đổi thời gian cho lịch{" "}
              <span className="font-medium text-foreground">
                {rescheduleTarget && formatBookingServiceName(rescheduleTarget.serviceName)}
              </span>
              . Khách hàng cần xác nhận trước khi áp dụng.
            </p>
            <div className="space-y-1.5">
              <Label htmlFor="booking-reschedule-start">Thời gian bắt đầu mới</Label>
              <Input
                id="booking-reschedule-start"
                type="datetime-local"
                required
                value={rescheduleStart}
                onChange={(e) => setRescheduleStart(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="booking-reschedule-end">Thời gian kết thúc mới</Label>
              <Input
                id="booking-reschedule-end"
                type="datetime-local"
                required
                value={rescheduleEnd}
                onChange={(e) => setRescheduleEnd(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="booking-reschedule-reason">Lý do đổi lịch</Label>
              <Input
                id="booking-reschedule-reason"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="VD: Kỹ thuật viên gặp sự cố kẹt xe / điều phối lại..."
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={rescheduleMutation.isPending}
                onClick={() => setRescheduleTarget(null)}
              >
                Đóng
              </Button>
              <Button type="submit" disabled={rescheduleMutation.isPending}>
                {rescheduleMutation.isPending ? "Đang gửi..." : "Gửi đề xuất"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Receipt, Eye, PackageCheck, Scale, UserCheck, XCircle } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { disputesHttpApi } from "@/features/disputes/api/disputes.http";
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
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { RowActionsMenu } from "@/shared/ui/row-actions-menu";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Skeleton } from "@/shared/ui/skeleton";
import { formatShortId, formatVnd } from "@/shared/lib/utils";
import { OrgBookingPaymentsDrawer } from "./org-booking-payments-drawer";
import { getServiceCategoryMeta } from "./org-services-panel";

const TERMINAL_BOOKING_STATUSES = new Set([
  "COMPLETED",
  "ACCEPTED",
  "CUSTOMER_NO_SHOW",
  "CLOSED_UNRESOLVED",
  "CANCELLED",
  "EXPIRED",
]);

const SAME_ORG_REASSIGN_STATUSES = new Set([
  "WAITING_FOR_PARTS",
  "REVISION_REQUESTED",
  "IN_PROGRESS",
]);

const PURPOSE_LABELS: Readonly<Record<string, string>> = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Xử lý bảo hành",
};

const ALLOCATION_LABELS: Readonly<Record<string, string>> = {
  UNALLOCATED: "Chưa phân công",
  PENDING: "Đang phân công",
  ALLOCATED: "Đã phân công",
  RELEASED: "Đã giải phóng lịch làm việc",
  FAILED: "Phân công chưa thành công",
};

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
  APPROVED: "Đã duyệt",
  REJECTED: "Đã từ chối",
  EXPIRED: "Hết hạn",
};

export function assignmentUnavailableLabel(reason?: string | null): string | null {
  if (!reason) return null;
  const labels: Readonly<Record<string, string>> = {
    TECHNICIAN_OFFLINE: "Đang ngoại tuyến",
    SPECIALTY_MISMATCH: "Chưa đúng chuyên môn",
    TECHNICIAN_SCHEDULE_CONFLICT: "Trùng lịch hẹn khác",
    NO_AVAILABLE_SCHEDULE: "Không có ca làm việc phù hợp",
    PROVIDER_NOT_ACTIVE: "Tổ chức chưa hoạt động",
    SERVICE_NOT_AVAILABLE: "Dịch vụ không khả dụng",
    NO_ACTIVE_ALLOCATION: "Chưa có phân công hiện tại",
    SAME_TECHNICIAN: "Đang phụ trách lịch này",
    INVALID_APPOINTMENT: "Khung giờ hẹn không hợp lệ",
  };
  return labels[reason] ?? "Chưa sẵn sàng cho lịch hẹn này";
}

export function formatBookingServiceName(name: string) {
  const category = /^([A-Z][A-Z0-9_]*)\s*\(([A-Z_]+)\)$/.exec(name);
  if (!category) return getServiceCategoryMeta(name)?.label ?? name;
  return getServiceCategoryMeta(category[1])?.label ?? PURPOSE_LABELS[category[2]] ?? "Dịch vụ";
}

const bookingTime = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

function formatBookingTime(value?: string | null, end?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(timestamp)) return "Chưa xác nhận";
  const endTimestamp = end ? Date.parse(end) : NaN;
  return endTimestamp > timestamp
    ? bookingTime.formatRange(timestamp, endTimestamp)
    : bookingTime.format(timestamp);
}

export function bookingAssignmentAction(booking?: {
  status: string;
  allocationStatus?: string;
  assignedTechnicianId?: string | null;
  version?: number;
}) {
  if (!booking || !Number.isInteger(booking.version)) return null;
  if (booking.status === "REQUESTED" && booking.allocationStatus === "UNALLOCATED" &&
      !booking.assignedTechnicianId) return "assign";
  if (booking.status === "ASSIGNED" && booking.allocationStatus === "ALLOCATED" &&
      booking.assignedTechnicianId) return "replace";
  if (SAME_ORG_REASSIGN_STATUSES.has(booking.status) &&
      booking.allocationStatus && booking.allocationStatus !== "PENDING") return "reassign";
  return null;
}

function assignmentErrorMessage(error: unknown) {
  if (!(error instanceof GatewayApiError)) return "Không thể phân công kỹ thuật viên.";
  if (error.message.includes("no available schedule window")) {
    return "Kỹ thuật viên không đáp ứng thời gian hẹn hoặc chuyên môn. Hãy chọn người khác.";
  }
  if (error.errorCode === "TECHNICIAN_NOT_FOUND") {
    return "Không tìm thấy kỹ thuật viên trong tổ chức. Hãy chọn lại.";
  }
  if (error.status === 403) return "Bạn không có quyền phân công lịch hẹn này.";
  if ([409, 412, 428].includes(error.status)) {
    return "Không thể phân công lúc này. Hãy kiểm tra trạng thái lịch hẹn và thử lại.";
  }
  return "Không thể phân công kỹ thuật viên.";
}

export function OrgBookingsTable({
  organizationId,
  initialBookings,
}: {
  organizationId: string;
  initialBookings: OrgBookingItem[];
}) {
  const router = useRouter();

  const [bookings, setBookings] =
    React.useState<OrgBookingItem[]>(initialBookings);
  const [paymentBookingId, setPaymentBookingId] = React.useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = React.useState<OrgBookingItem | null>(
    null
  );
  const [reason, setReason] = React.useState("");

  const [assignTarget, setAssignTarget] =
    React.useState<OrgBookingItem | null>(null);
  const [selectedTechId, setSelectedTechId] = React.useState("");
  const [assignReason, setAssignReason] = React.useState("");

  const [detailTarget, setDetailTarget] =
    React.useState<BookingDetailDto | null>(null);
  const [disputeBookingId, setDisputeBookingId] = React.useState<string | null>(
    null
  );
  const [partsBookingId, setPartsBookingId] = React.useState<string | null>(
    null
  );

  const assignmentQuery = useQuery({
    queryKey: ["org-booking-assignment", organizationId, assignTarget?.id],
    enabled: Boolean(assignTarget),
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const bookingId = assignTarget?.id;
      if (!bookingId) throw new Error("Vui lòng chọn lịch hẹn");
      const [booking, candidates] = await Promise.all([
        orgOpsHttpApi.getBooking(organizationId, bookingId),
        orgOpsHttpApi.listAssignmentCandidates(organizationId, bookingId),
      ]);
      return { booking, candidates };
    },
  });
  const assignmentBooking = assignmentQuery.data?.booking;
  const assignmentAction = bookingAssignmentAction(assignmentBooking);
  const candidates = (assignmentQuery.data?.candidates ?? []).filter(
    (c) => c.technicianId !== assignmentBooking?.assignedTechnicianId
  );
  const eligibleCandidates = candidates.filter((c) => !c.unavailableReason);
  const unavailableCandidates = candidates.filter((c) => Boolean(c.unavailableReason));

  const assignMutation = useMutation({
    mutationFn: ({
      target,
      technicianId,
      note,
    }: {
      target: BookingDetailDto;
      technicianId: string;
      note: string;
    }) =>
      SAME_ORG_REASSIGN_STATUSES.has(target.status)
        ? disputesHttpApi.orgReassignSameOrgTechnician(
            organizationId,
            target.id,
            { technicianId, note: note || undefined },
            target.version
          )
        : orgOpsHttpApi.assignTechnician(
            organizationId,
            target.id,
            { technicianId, reason: note },
            target.version
          ),
    onSuccess: (updated, vars) => {
      setBookings((prev) =>
        prev.map((b) =>
          b.id === vars.target.id
            ? {
                ...b,
                status: updated.status,
                allocationStatus: "allocationStatus" in updated && typeof updated.allocationStatus === "string"
                  ? updated.allocationStatus
                  : b.allocationStatus,
                technicianId: updated.assignedTechnicianId ?? null,
                technicianName: updated.assignedTechnicianName ??
                  eligibleCandidates.find((c) => c.technicianId === updated.assignedTechnicianId)?.fullName ??
                  null,
                version: updated.version ?? b.version,
              }
            : b
        )
      );
      toast.success(
        vars.target.status !== "REQUESTED"
          ? "Đã đổi kỹ thuật viên"
          : "Đã điều phối kỹ thuật viên"
      );
      setAssignTarget(null);
      router.refresh();
    },
    onError: async (err) => {
      toast.error(assignmentErrorMessage(err));
      await assignmentQuery.refetch();
    },
  });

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

  const busyId = assignMutation.isPending
    ? assignMutation.variables?.target.id ?? null
    : cancelMutation.isPending
      ? cancelMutation.variables?.target.id ?? null
      : null;
  const loadingTechs = assignmentQuery.isFetching;
  const loadingDetail = detailMutation.isPending;

  const openAssignDialog = React.useCallback(
    (b: OrgBookingItem) => {
      setAssignTarget(b);
      setSelectedTechId("");
      setAssignReason("");
    },
    []
  );

  const canSubmitAssignment = Boolean(
    assignmentAction && !loadingTechs && !assignmentQuery.isError &&
    !assignMutation.isPending && eligibleCandidates.some((c) => c.technicianId === selectedTechId)
  );

  function handleAssignConfirm(e: React.FormEvent) {
    e.preventDefault();
    if (!assignmentBooking || !canSubmitAssignment) return;
    assignMutation.mutate({
      target: assignmentBooking,
      technicianId: selectedTechId,
      note: assignReason,
    });
  }

  const openDetail = React.useCallback(
    (b: OrgBookingItem) => {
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
        createdAt: b.createdAt,
        workUpdates: [],
      });
      detailMutation.mutate(b.id);
    },
    [detailMutation]
  );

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
        cell: ({ row }) => (
          <span className="font-mono text-xs" title={row.original.id}>
            #{formatShortId(row.original.id)}
          </span>
        ),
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
          const canCancel = !TERMINAL_BOOKING_STATUSES.has(b.status);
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

  return (
    <>
      {paymentBookingId && <OrgBookingPaymentsDrawer key={paymentBookingId} organizationId={organizationId}
        bookingId={paymentBookingId} onClose={() => setPaymentBookingId(null)} />}
      <DataTable
        hideSearch
        serverSide
        data={bookings}
        columns={columns}
        emptyMessage="Không có lịch hẹn phù hợp với trạng thái đã chọn."
      />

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

      <Dialog
        open={Boolean(assignTarget)}
        onOpenChange={(open) => {
          if (!open) setAssignTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {assignTarget?.status === "ASSIGNED" ||
              (assignTarget ? SAME_ORG_REASSIGN_STATUSES.has(assignTarget.status) : false)
                ? "Đổi kỹ thuật viên"
                : "Điều phối kỹ thuật viên"}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAssignConfirm} className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Lịch hẹn{" "}
              <strong className="text-foreground">
                {assignTarget && formatBookingServiceName(assignTarget.serviceName)}
              </strong>{" "}
              — Hiện tại:{" "}
              <strong className="text-foreground">
                {assignmentBooking
                  ? assignmentBooking.assignedTechnicianName ?? "Chưa phân công"
                  : assignTarget?.technicianName ?? "Chưa phân công"}
              </strong>
            </p>
            {assignmentBooking && (
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-muted-foreground">Loại lịch</dt>
                  <dd>{PURPOSE_LABELS[assignmentBooking.purpose ?? ""] ?? "Dịch vụ"}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Chuyên môn yêu cầu</dt>
                  <dd>
                    {getServiceCategoryMeta(assignmentBooking.deviceType ?? "")?.label ??
                      (assignmentBooking.deviceType || "Theo dịch vụ")}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Lịch hẹn</dt>
                  <dd>{formatBookingTime(assignmentBooking.preferredStart, assignmentBooking.preferredEnd)}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Phân công</dt>
                  <dd>{ALLOCATION_LABELS[assignmentBooking.allocationStatus] ?? "Đang xác minh"}</dd>
                </div>
              </dl>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="assign-tech-select">Chọn kỹ thuật viên</Label>
              {loadingTechs ? (
                <div
                  role="status"
                  aria-label="Đang tải danh sách kỹ thuật viên"
                  aria-busy="true"
                >
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : assignmentQuery.isError ? (
                <div className="space-y-2">
                  <p className="text-sm text-destructive">Không tải được thông tin điều phối.</p>
                  <Button type="button" variant="outline" onClick={() => assignmentQuery.refetch()}>
                    Thử lại
                  </Button>
                </div>
              ) : !assignmentAction ? (
                <p className="text-sm text-muted-foreground">
                  Lịch hẹn hiện chưa thể điều phối. Nếu đang phân công, hãy thử lại sau.
                </p>
              ) : candidates.length === 0 ? (
                <p className="text-xs text-destructive">
                  Không có kỹ thuật viên nào khác đang hoạt động.
                </p>
              ) : (
                <>
                  <NativeSelect
                    id="assign-tech-select"
                    value={selectedTechId}
                    onChange={(e) => setSelectedTechId(e.target.value)}
                    required
                  >
                    <NativeSelectOption value="" disabled>
                      {eligibleCandidates.length > 0
                        ? "Chọn kỹ thuật viên khả dụng"
                        : "Chưa có kỹ thuật viên khả dụng"}
                    </NativeSelectOption>
                    {eligibleCandidates.map((c) => (
                      <NativeSelectOption key={c.technicianId} value={c.technicianId}>
                        {c.fullName}
                        {c.specialties.length > 0
                          ? ` (${c.specialties.map((s) => getServiceCategoryMeta(s)?.label ?? s).join(", ")})`
                          : ""}
                      </NativeSelectOption>
                    ))}
                    {unavailableCandidates.map((c) => (
                      <NativeSelectOption key={c.technicianId} value={c.technicianId} disabled>
                        {c.fullName} — {assignmentUnavailableLabel(c.unavailableReason)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {eligibleCandidates.length === 0 && (
                    <p className="text-xs text-destructive">
                      Chưa có kỹ thuật viên khả dụng cho khung giờ và chuyên môn này.
                    </p>
                  )}
                  {unavailableCandidates.length > 0 && (
                    <ul className="space-y-1 rounded-md border border-border/70 bg-muted/30 p-2 text-xs text-muted-foreground">
                      {unavailableCandidates.map((c) => (
                        <li key={c.technicianId} className="flex justify-between gap-2">
                          <span>{c.fullName}</span>
                          <span className="text-right">{assignmentUnavailableLabel(c.unavailableReason)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="assign-reason">Lý do điều phối</Label>
              <Input
                id="assign-reason"
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setAssignTarget(null)}
              >
                Đóng
              </Button>
              <Button
                type="submit"
                disabled={!canSubmitAssignment}
              >
                {busyId ? "Đang xử lý..." : "Xác nhận"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <ContextInspector
        open={Boolean(detailTarget)}
        onClose={() => setDetailTarget(null)}
        title={`Chi tiết lịch hẹn #${formatShortId(detailTarget?.id ?? "")}`}
        subtitle={detailTarget ? formatBookingServiceName(detailTarget.serviceName) : undefined}
        className="max-w-lg"
      >
        {detailTarget ? (
          <div className="space-y-4 text-sm">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <span className="text-xs text-muted-foreground">Khách hàng</span>
                <p className="font-medium">
                  {detailTarget.requesterName || "Chưa có tên khách hàng"}
                </p>
              </div>
              <div>
                <span className="text-xs text-muted-foreground">
                  Kỹ thuật viên
                </span>
                <p className="font-medium">
                  {detailTarget.assignedTechnicianName ?? "Chưa phân công"}
                </p>
              </div>
              <div>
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
                <span className="text-xs text-muted-foreground">Báo giá</span>
                <p className="font-medium">
                  {formatVnd(detailTarget.quotedPrice)}
                </p>
              </div>
              {detailTarget.preferredStart ? (
                <div>
                  <span className="text-xs text-muted-foreground">
                    Lịch hẹn mong muốn
                  </span>
                  <p className="font-medium">
                    {formatBookingTime(detailTarget.preferredStart, detailTarget.preferredEnd)}
                  </p>
                </div>
              ) : null}
              {detailTarget.createdAt ? (
                <div>
                  <span className="text-xs text-muted-foreground">
                    Ngày tạo
                  </span>
                  <p className="font-medium">
                    {formatBookingTime(detailTarget.createdAt)}
                  </p>
                </div>
              ) : null}
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold">
                Tiến độ & minh chứng công việc
              </h3>
              {loadingDetail ? (
                <div
                  className="space-y-2"
                  role="status"
                  aria-label="Đang tải tiến độ"
                  aria-busy="true"
                >
                  {[0, 1].map((row) => (
                    <div
                      key={row}
                      className="space-y-3 rounded-lg border border-border p-3"
                    >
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
                    <div
                      key={wu.id}
                      className="rounded-lg border border-border p-3 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="outline">{WORK_UPDATE_LABELS[wu.kind] ?? "Cập nhật công việc"}</Badge>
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
                        <p className="text-xs text-muted-foreground">
                          {wu.note}
                        </p>
                      ) : null}
                      {wu.evidence && wu.evidence.length > 0 ? (
                        <div className="flex flex-wrap gap-2 pt-1">
                          {wu.evidence.map((ev) =>
                            ev.signedUrl ? (
                              <a
                                key={ev.id}
                                href={ev.signedUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="block rounded border border-border overflow-hidden hover:opacity-85"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={ev.signedUrl}
                                  alt="Minh chứng công việc"
                                  className="h-16 w-16 object-cover"
                                />
                              </a>
                            ) : null
                          )}
                        </div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}
      </ContextInspector>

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
    </>
  );
}

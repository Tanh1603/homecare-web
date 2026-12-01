"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { disputesHttpApi } from "@/features/disputes/api/disputes.http";
import type { OrgBookingItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";
import { getServiceCategoryMeta } from "./org-services-panel";

export const SAME_ORG_REASSIGN_STATUSES = new Set([
  "WAITING_FOR_PARTS",
  "REVISION_REQUESTED",
  "IN_PROGRESS",
]);

export const PURPOSE_LABELS: Readonly<Record<string, string>> = {
  DIAGNOSTIC: "Khảo sát",
  REPAIR: "Sửa chữa",
  INSTALLATION: "Lắp đặt",
  REPLACEMENT: "Thay thế",
  WARRANTY_REWORK: "Xử lý bảo hành",
};

export const ALLOCATION_LABELS: Readonly<Record<string, string>> = {
  UNALLOCATED: "Chưa phân công",
  PENDING: "Đang phân công",
  ALLOCATED: "Đã phân công",
  RELEASED: "Đã giải phóng lịch làm việc",
  FAILED: "Phân công chưa thành công",
};

const bookingTime = new Intl.DateTimeFormat("vi-VN", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "Asia/Ho_Chi_Minh",
});

export function formatBookingTime(value?: string | null, end?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  if (!Number.isFinite(timestamp)) return "Chưa xác nhận";
  const endTimestamp = end ? Date.parse(end) : NaN;
  return endTimestamp > timestamp
    ? bookingTime.formatRange(timestamp, endTimestamp)
    : bookingTime.format(timestamp);
}

export function formatBookingServiceName(name: string) {
  const category = /^([A-Z][A-Z0-9_]*)\s*\(([A-Z_]+)\)$/.exec(name);
  if (!category) return getServiceCategoryMeta(name)?.label ?? name;
  return getServiceCategoryMeta(category[1])?.label ?? PURPOSE_LABELS[category[2]] ?? "Dịch vụ";
}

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

export function OrgBookingAssignDialog({
  organizationId,
  assignTarget,
  onClose,
  onAssigned,
}: {
  organizationId: string;
  assignTarget: OrgBookingItem | null;
  onClose: () => void;
  onAssigned: (
    updated: Pick<BookingDetailDto, "id" | "status" | "assignedTechnicianId" | "assignedTechnicianName" | "version"> & {
      allocationStatus?: string;
    },
    targetId: string,
    fallbackTechName: string | null
  ) => void;
}) {
  const [selectedTechId, setSelectedTechId] = React.useState("");
  const [assignReason, setAssignReason] = React.useState("");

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
      const fallbackTechName =
        eligibleCandidates.find((c) => c.technicianId === updated.assignedTechnicianId)?.fullName ??
        null;
      toast.success(
        vars.target.status !== "REQUESTED"
          ? "Đã đổi kỹ thuật viên"
          : "Đã điều phối kỹ thuật viên"
      );
      onAssigned(updated, vars.target.id, fallbackTechName);
    },
    onError: async (err) => {
      toast.error(assignmentErrorMessage(err));
      await assignmentQuery.refetch();
    },
  });

  const loadingTechs = assignmentQuery.isFetching;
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

  return (
    <Dialog
      open={Boolean(assignTarget)}
      onOpenChange={(open) => {
        if (!open) onClose();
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
              onClick={onClose}
            >
              Đóng
            </Button>
            <Button
              type="submit"
              disabled={!canSubmitAssignment}
            >
              {assignMutation.isPending ? "Đang xử lý..." : "Xác nhận"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

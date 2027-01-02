"use client";

import * as React from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CalendarClock, CheckCircle2, Search, UserCheck, Wrench, X } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { disputesHttpApi } from "@/features/disputes/api/disputes.http";
import type { OrgBookingItem } from "../api/org-ops.adapter";
import { orgOpsHttpApi, type BookingDetailDto } from "../api/org-ops.http";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { cn } from "@/shared/lib/utils";
import {
  formatBookingServiceName,
  getServiceCategoryLabel,
  PURPOSE_LABELS,
} from "../lib/service-labels";
import {
  buildCategoryLookup,
  useActiveServiceCategories,
} from "@/shared/api/service-categories";

export { formatBookingServiceName, PURPOSE_LABELS };

export const SAME_ORG_REASSIGN_STATUSES = new Set([
  "WAITING_FOR_PARTS",
  "REVISION_REQUESTED",
  "IN_PROGRESS",
]);

export const ALLOCATION_LABELS: Readonly<Record<string, string>> = {
  UNALLOCATED: "Chưa phân công",
  PENDING: "Đang phân công",
  ALLOCATED: "Đã phân công",
  RELEASED: "Đã giải phóng lịch làm việc",
  FAILED: "Phân công chưa thành công",
};

export const ASSIGNMENT_STATUS_LABELS: Readonly<Record<string, string>> = {
  UNASSIGNED: "Chưa phân công",
  PLANNED: "Dự kiến phân công",
  OFFERED: "Đang chờ KTV xác nhận",
  COMMITTED: "KTV đã nhận ca",
  REASSIGNING: "Đang tìm KTV thay thế",
  UNFULFILLABLE: "Chưa có KTV thay thế",
};

const bookingTime = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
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

export function assignmentUnavailableLabel(reason?: string | null): string | null {
  if (!reason) return null;
  const labels: Readonly<Record<string, string>> = {
    TECHNICIAN_OFFLINE: "Đang ngoại tuyến",
    SPECIALTY_MISMATCH: "Chưa đúng chuyên môn",
    TECHNICIAN_QUALIFICATION_REQUIRED: "Thiếu chứng chỉ KTV bắt buộc",
    TECHNICIAN_CREDENTIAL_EXPIRED: "Chứng chỉ KTV đã hết hạn",
    TECHNICIAN_CREDENTIAL_PENDING: "Chứng chỉ KTV đang chờ duyệt",
    TECHNICIAN_CREDENTIAL_REJECTED: "Chứng chỉ KTV bị từ chối",
    TECHNICIAN_SCHEDULE_CONFLICT: "Trùng lịch hẹn khác",
    NO_AVAILABLE_SCHEDULE: "Không có ca làm việc phù hợp",
    OUTSIDE_SERVICE_AREA: "KTV không phụ trách khu vực này",
    STALE_ASSIGNMENT_GENERATION: "Lệnh phân công đã thay đổi, vui lòng tải lại",
    ALLOCATION_UNKNOWN: "Hệ thống điều phối quá tải tạm thời",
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
  assignmentStatus?: string | null;
  assignedTechnicianId?: string | null;
  version?: number;
}) {
  if (!booking || !Number.isInteger(booking.version)) return null;
  if (
    booking.status === "REQUESTED" &&
    (booking.allocationStatus === "UNALLOCATED" ||
      booking.assignmentStatus === "UNFULFILLABLE") &&
    !booking.assignedTechnicianId
  )
    return "assign";
  if (
    booking.status === "ASSIGNED" &&
    (booking.allocationStatus === "ALLOCATED" ||
      booking.assignmentStatus === "REASSIGNING") &&
    booking.assignedTechnicianId
  )
    return "replace";
  if (
    SAME_ORG_REASSIGN_STATUSES.has(booking.status) &&
    booking.allocationStatus &&
    booking.allocationStatus !== "PENDING"
  )
    return "reassign";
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
    return error.message || "Không thể phân công lúc này. Hãy kiểm tra trạng thái lịch hẹn và thử lại.";
  }
  return "Không thể phân công kỹ thuật viên.";
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "KT";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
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
    updated: Pick<
      BookingDetailDto,
      "id" | "status" | "assignedTechnicianId" | "assignedTechnicianName" | "version"
    > & {
      allocationStatus?: string;
    },
    targetId: string,
    fallbackTechName: string | null
  ) => void;
}) {
  const [selectedTechId, setSelectedTechId] = React.useState("");
  const [assignReason, setAssignReason] = React.useState("");
  const [techSearch, setTechSearch] = React.useState("");

  const categoriesQuery = useActiveServiceCategories();
  const categoryLookup = React.useMemo(
    () => buildCategoryLookup(categoriesQuery.data),
    [categoriesQuery.data]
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

  const normalizedQuery = techSearch.trim().toLowerCase();
  const matchesFilter = React.useCallback(
    (c: (typeof candidates)[number]) => {
      if (!normalizedQuery) return true;
      if (c.fullName.toLowerCase().includes(normalizedQuery)) return true;
      return c.specialties.some((s) => {
        const label = getServiceCategoryLabel(s, categoryLookup);
        return label.toLowerCase().includes(normalizedQuery) || s.toLowerCase().includes(normalizedQuery);
      });
    },
    [categoryLookup, normalizedQuery]
  );

  const eligibleCandidates = candidates.filter((c) => !c.unavailableReason);
  const unavailableCandidates = candidates.filter((c) => Boolean(c.unavailableReason));
  const filteredEligible = eligibleCandidates.filter(matchesFilter);
  const filteredUnavailable = unavailableCandidates.filter(matchesFilter);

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
    assignmentAction &&
      !loadingTechs &&
      !assignmentQuery.isError &&
      !assignMutation.isPending &&
      eligibleCandidates.some((c) => c.technicianId === selectedTechId)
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

  const isReassign =
    assignTarget?.status === "ASSIGNED" ||
    (assignTarget ? SAME_ORG_REASSIGN_STATUSES.has(assignTarget.status) : false);

  return (
    <Dialog
      open={Boolean(assignTarget)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-xl overflow-hidden p-0">
        <form onSubmit={handleAssignConfirm} className="flex max-h-[88dvh] flex-col">
          {/* Header */}
          <DialogHeader className="border-b border-border px-6 py-4 pr-12">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <UserCheck className="h-5 w-5" />
              </div>
              <div className="min-w-0 space-y-1">
                <DialogTitle className="text-base font-semibold text-foreground">
                  {isReassign ? "Đổi kỹ thuật viên" : "Điều phối kỹ thuật viên"}
                </DialogTitle>
                <p className="text-xs text-muted-foreground">
                  {assignTarget ? formatBookingServiceName(assignTarget.serviceName) : "Dịch vụ"} · Hiện tại:{" "}
                  <span className="font-medium text-foreground">
                    {assignmentBooking
                      ? assignmentBooking.assignedTechnicianName ?? "Chưa phân công"
                      : assignTarget?.technicianName ?? "Chưa phân công"}
                  </span>
                </p>
              </div>
            </div>
          </DialogHeader>

          {/* Scrollable Body */}
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {assignmentBooking ? (
              <dl className="grid grid-cols-1 gap-3 rounded-xl border border-border/80 bg-muted/35 p-3.5 text-xs sm:grid-cols-2">
                <div className="flex items-start gap-2">
                  <Wrench className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <dt className="text-muted-foreground">Loại lịch &amp; chuyên môn</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {PURPOSE_LABELS[assignmentBooking.purpose ?? ""] ?? "Dịch vụ"} ·{" "}
                      {assignmentBooking.deviceType
                        ? getServiceCategoryLabel(assignmentBooking.deviceType, categoryLookup)
                        : "Theo dịch vụ"}
                    </dd>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  <div>
                    <dt className="text-muted-foreground">Khung giờ hẹn</dt>
                    <dd className="mt-0.5 font-medium text-foreground">
                      {formatBookingTime(assignmentBooking.preferredStart, assignmentBooking.preferredEnd)}
                    </dd>
                  </div>
                </div>
              </dl>
            ) : null}

            {/* Technician Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="assign-tech-search" className="text-sm font-medium">
                  Chọn kỹ thuật viên phụ trách
                </Label>
                {!loadingTechs && !assignmentQuery.isError ? (
                  <span className="text-xs text-muted-foreground">
                    {eligibleCandidates.length} khả dụng / {candidates.length} nhân sự
                  </span>
                ) : null}
              </div>

              {loadingTechs ? (
                <div
                  role="status"
                  aria-label="Đang tải danh sách kỹ thuật viên"
                  aria-busy="true"
                  className="space-y-2"
                >
                  <Skeleton className="h-9 w-full rounded-lg" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                </div>
              ) : assignmentQuery.isError ? (
                <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                  <p className="text-sm text-destructive">Không tải được danh sách kỹ thuật viên.</p>
                  <Button type="button" size="sm" variant="outline" onClick={() => assignmentQuery.refetch()}>
                    Thử lại
                  </Button>
                </div>
              ) : !assignmentAction ? (
                <p className="rounded-lg border border-border bg-muted/30 p-3 text-sm text-muted-foreground">
                  Lịch hẹn hiện chưa thể điều phối. Nếu đang phân công, hãy thử lại sau.
                </p>
              ) : candidates.length === 0 ? (
                <p className="rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-xs text-destructive">
                  Không có kỹ thuật viên nào khác đang hoạt động trong tổ chức.
                </p>
              ) : (
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      id="assign-tech-search"
                      value={techSearch}
                      onChange={(e) => setTechSearch(e.target.value)}
                      placeholder="Tìm theo tên hoặc chuyên môn..."
                      className="pl-9 pr-9"
                    />
                    {techSearch ? (
                      <button
                        type="button"
                        aria-label="Xóa từ khóa tìm kiếm"
                        onClick={() => setTechSearch("")}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>

                  {eligibleCandidates.length === 0 ? (
                    <p className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
                      Chưa có kỹ thuật viên khả dụng cho khung giờ và chuyên môn này.
                    </p>
                  ) : null}

                  <div
                    role="radiogroup"
                    aria-label="Danh sách kỹ thuật viên"
                    className="max-h-60 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-background"
                  >
                    {filteredEligible.length === 0 && filteredUnavailable.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        Không tìm thấy kỹ thuật viên phù hợp từ khóa.
                      </p>
                    ) : (
                      <>
                        {filteredEligible.map((c) => {
                          const isSelected = selectedTechId === c.technicianId;
                          return (
                            <button
                              key={c.technicianId}
                              type="button"
                              role="radio"
                              aria-checked={isSelected}
                              onClick={() => setSelectedTechId(c.technicianId)}
                              className={cn(
                                "flex w-full items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors hover:bg-accent/60 focus-visible:outline-2 focus-visible:outline-primary",
                                isSelected && "bg-primary/8 hover:bg-primary/10"
                              )}
                            >
                              <div className="flex min-w-0 items-center gap-3">
                                <span
                                  className={cn(
                                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                                    isSelected
                                      ? "bg-primary text-primary-foreground"
                                      : "bg-secondary text-secondary-foreground"
                                  )}
                                >
                                  {getInitials(c.fullName)}
                                </span>
                                <div className="min-w-0 space-y-1">
                                  <p className="truncate text-sm font-medium text-foreground">
                                    {c.fullName}
                                  </p>
                                  <div className="flex flex-wrap gap-1">
                                    {c.specialties.length > 0 ? (
                                      c.specialties.map((s) => (
                                        <Badge key={s} variant="secondary" className="text-[10px] font-normal">
                                          {getServiceCategoryLabel(s, categoryLookup)}
                                        </Badge>
                                      ))
                                    ) : (
                                      <span className="text-[11px] text-muted-foreground">Đa năng</span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                <Badge variant="outline" className="border-success/40 bg-success/10 text-[11px] text-success">
                                  Sẵn sàng
                                </Badge>
                                <span
                                  className={cn(
                                    "flex h-5 w-5 items-center justify-center rounded-full border transition-colors",
                                    isSelected
                                      ? "border-primary bg-primary text-primary-foreground"
                                      : "border-muted-foreground/40 bg-background"
                                  )}
                                >
                                  {isSelected ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                                </span>
                              </div>
                            </button>
                          );
                        })}

                        {filteredUnavailable.map((c) => (
                          <div
                            key={c.technicianId}
                            aria-disabled="true"
                            className="flex items-center justify-between gap-3 bg-muted/25 px-3.5 py-2.5 opacity-65"
                          >
                            <div className="flex min-w-0 items-center gap-3">
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                                {getInitials(c.fullName)}
                              </span>
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-foreground">
                                  {c.fullName}
                                </p>
                              </div>
                            </div>
                            <Badge variant="outline" className="shrink-0 text-[11px] text-muted-foreground">
                              {assignmentUnavailableLabel(c.unavailableReason)}
                            </Badge>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Reason */}
            <div className="space-y-1.5">
              <Label htmlFor="assign-reason" className="text-sm font-medium">
                Ghi chú / Lý do điều phối
              </Label>
              <Input
                id="assign-reason"
                value={assignReason}
                onChange={(e) => setAssignReason(e.target.value)}
                placeholder="Ví dụ: Gần khu vực khách hàng, đúng chuyên môn..."
              />
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/20 px-6 py-3.5">
            <Button type="button" variant="outline" onClick={onClose}>
              Đóng
            </Button>
            <Button type="submit" disabled={!canSubmitAssignment}>
              {assignMutation.isPending
                ? "Đang xử lý..."
                : isReassign
                  ? "Xác nhận đổi KTV"
                  : "Xác nhận điều phối"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

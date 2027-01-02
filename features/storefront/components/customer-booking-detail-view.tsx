"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  CalendarCheck,
  CalendarClock,
  CheckCircle2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Star,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  customerClientApi,
  type BookingSummary,
} from "@/features/storefront/api/storefront.client";
import {
  MAX_BOOKING_HORIZON_DAYS,
  availableHourSlotsForDate,
  buildUpcomingBookingDays,
  computeWindowForIsoDate,
  formatVnWindowLabel,
  getBookingDateBounds,
} from "@/features/storefront/lib/booking-time-slot";
import { formatBookingServiceName } from "@/features/org-ops/lib/service-labels";
import { cn, formatDateTime, formatVnd } from "@/shared/lib/utils";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";

export function CustomerBookingDetailView({ bookingId }: { bookingId: string }) {
  const queryClient = useQueryClient();
  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState("");

  // Reschedule modal state
  const [anchorMillis] = React.useState(() => Date.now());
  const dateBounds = React.useMemo(
    () => getBookingDateBounds(anchorMillis, MAX_BOOKING_HORIZON_DAYS),
    [anchorMillis]
  );
  const [rescheduleOpen, setRescheduleOpen] = React.useState(false);
  const [rescheduleIsoDate, setRescheduleIsoDate] = React.useState(
    () => buildUpcomingBookingDays(Date.now(), 2)[1]?.isoDate ?? dateBounds.minIsoDate
  );
  const [rescheduleSlotIdx, setRescheduleSlotIdx] = React.useState(2);
  const [rescheduleReason, setRescheduleReason] = React.useState("");

  // Revision modal state
  const [revisionOpen, setRevisionOpen] = React.useState(false);
  const [revisionReason, setRevisionReason] = React.useState("");
  const [disputeOpen, setDisputeOpen] = React.useState(false);
  const [disputeReason, setDisputeReason] = React.useState("");
  const [disputeDescription, setDisputeDescription] = React.useState("");

  const { data: booking, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-booking", bookingId],
    queryFn: () => customerClientApi.getBooking(bookingId),
    refetchOnWindowFocus: true,
  });

  const issueMediaQueries = useQueries({
    queries: (booking?.issueMediaIds ?? []).map((mediaId) => ({
      queryKey: ["booking-issue-media", bookingId, mediaId],
      queryFn: () => customerClientApi.getBookingIssueMediaUrl(bookingId, mediaId),
      staleTime: 5 * 60_000,
      retry: false,
    })),
  });

  const { data: reviewEligibility, refetch: refetchReview } = useQuery({
    queryKey: ["service-review-eligibility", bookingId],
    queryFn: () => customerClientApi.getServiceReviewEligibility(bookingId),
    enabled: Boolean(booking && ["ACCEPTED", "COMPLETED"].includes(booking.status)),
    retry: false,
  });

  const handleBookingMutationError = React.useCallback(
    (err: unknown, fallback: string) => {
      if (err instanceof GatewayApiError && (err.status === 412 || err.status === 428)) {
        void queryClient.invalidateQueries({ queryKey: ["customer-booking", bookingId] });
        toast.error(
          "Dữ liệu lịch hẹn vừa thay đổi, hệ thống đã tải lại phiên bản mới nhất. Vui lòng thử lại."
        );
        return;
      }
      toast.error(err instanceof Error ? err.message : fallback);
    },
    [bookingId, queryClient]
  );

  const syncBookingCache = React.useCallback(
    (updated?: BookingSummary) => {
      if (updated) {
        queryClient.setQueryData(["customer-booking", bookingId], updated);
      }
      void queryClient.invalidateQueries({ queryKey: ["customer-booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    [bookingId, queryClient]
  );

  const acceptMut = useMutation({
    mutationFn: () => customerClientApi.acceptCompletion(bookingId, booking?.version),
    onSuccess: (updated) => {
      toast.success("Đã nghiệm thu hoàn tất dịch vụ");
      syncBookingCache(updated);
      void queryClient.invalidateQueries({ queryKey: ["service-review-eligibility", bookingId] });
    },
    onError: (err) => handleBookingMutationError(err, "Không thể nghiệm thu"),
  });

  const revisionMut = useMutation({
    mutationFn: () => {
      const trimmed = revisionReason.trim();
      if (!trimmed) throw new Error("Vui lòng nhập lý do yêu cầu sửa lại");
      return customerClientApi.requestBookingRevision(bookingId, trimmed, booking?.version);
    },
    onSuccess: (updated) => {
      toast.success("Đã gửi yêu cầu sửa lại đến kỹ thuật viên");
      setRevisionOpen(false);
      setRevisionReason("");
      syncBookingCache(updated);
    },
    onError: (err) => handleBookingMutationError(err, "Không thể gửi yêu cầu sửa lại"),
  });

  const disputeMut = useMutation({
    mutationFn: () => {
      const reason = disputeReason.trim();
      if (!reason) throw new Error("Vui lòng nhập lý do mở tranh chấp");
      return customerClientApi.openBookingDispute(bookingId, {
        reason,
        description: disputeDescription.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Đã gửi khiếu nại tranh chấp. Quản trị viên và đối tác sẽ xem xét.");
      setDisputeOpen(false);
      setDisputeReason("");
      setDisputeDescription("");
      syncBookingCache();
    },
    onError: (err) => handleBookingMutationError(err, "Không thể mở tranh chấp"),
  });

  const cancelMut = useMutation({
    mutationFn: () =>
      customerClientApi.cancelBooking(bookingId, "Khách hàng hủy từ Web", booking?.version),
    onSuccess: (updated) => {
      toast.success("Đã hủy lịch hẹn");
      syncBookingCache(updated);
    },
    onError: (err) => handleBookingMutationError(err, "Không thể hủy lịch"),
  });

  const rescheduleDays = React.useMemo(
    () => buildUpcomingBookingDays(anchorMillis, 6),
    [anchorMillis]
  );
  const rescheduleSlots = React.useMemo(
    () => availableHourSlotsForDate(anchorMillis, rescheduleIsoDate),
    [anchorMillis, rescheduleIsoDate]
  );
  const selectedRescheduleSlot =
    rescheduleSlots[rescheduleSlotIdx] ?? rescheduleSlots[0] ?? null;
  const rescheduleWindow = React.useMemo(() => {
    if (!selectedRescheduleSlot) return null;
    return computeWindowForIsoDate(
      rescheduleIsoDate,
      selectedRescheduleSlot,
      false,
      90
    );
  }, [rescheduleIsoDate, selectedRescheduleSlot]);

  const rescheduleMut = useMutation({
    mutationFn: () => {
      if (!rescheduleWindow) throw new Error("Vui lòng chọn khung giờ mới");
      return customerClientApi.requestBookingReschedule(
        bookingId,
        {
          preferredStart: rescheduleWindow.start,
          preferredEnd: rescheduleWindow.end,
          reason: rescheduleReason.trim() || "Khách hàng yêu cầu đổi lịch từ Web",
        },
        booking?.version
      );
    },
    onSuccess: (updated) => {
      toast.success("Đã gửi yêu cầu đổi lịch hẹn");
      setRescheduleOpen(false);
      setRescheduleReason("");
      syncBookingCache(updated);
    },
    onError: (err) => handleBookingMutationError(err, "Không thể đổi lịch hẹn"),
  });

  const confirmRescheduleMut = useMutation({
    mutationFn: (approved: boolean) =>
      customerClientApi.confirmBookingReschedule(bookingId, approved, booking?.version),
    onSuccess: (updated, approved) => {
      toast.success(
        approved
          ? "Đã đồng ý lịch hẹn mới. Đơn vị cung cấp sẽ điều phối kỹ thuật viên theo khung giờ mới."
          : "Đã từ chối đề xuất đổi lịch"
      );
      syncBookingCache(updated);
    },
    onError: (err) => handleBookingMutationError(err, "Không thể phản hồi đề xuất đổi lịch"),
  });

  const extraCostMut = useMutation({
    mutationFn: ({ updateId, approved }: { updateId: string; approved: boolean }) =>
      customerClientApi.approveWorkUpdateExtraCost(
        bookingId,
        updateId,
        { approved },
        booking?.version
      ),
    onSuccess: (updated, vars) => {
      toast.success(
        vars.approved ? "Đã đồng ý chi phí phát sinh" : "Đã từ chối chi phí phát sinh"
      );
      syncBookingCache(updated);
    },
    onError: (err) => handleBookingMutationError(err, "Không thể xử lý chi phí phát sinh"),
  });

  const reviewMut = useMutation({
    mutationFn: () => {
      if (!comment.trim()) {
        throw new Error("Vui lòng nhập nhận xét dịch vụ");
      }
      return customerClientApi.createServiceReview({
        bookingId,
        providerId: booking?.providerId,
        rating,
        comment: comment.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Cảm ơn bạn đã gửi đánh giá dịch vụ!");
      setComment("");
      void refetchReview();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể gửi đánh giá"),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-44 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !booking) {
    return (
      <ErrorState
        title="Không tìm thấy lịch hẹn"
        message="Lịch hẹn không tồn tại hoặc bạn không có quyền xem."
        onRetry={() => refetch()}
      />
    );
  }

  const snap = booking.addressSnapshot;
  const addressText =
    snap?.formattedAddress ||
    [snap?.addressLine, snap?.wardName, snap?.provinceName].filter(Boolean).join(", ") ||
    booking.address ||
    "Chưa có địa chỉ";
  const price = booking.totalAmount ?? booking.quotedAmount ?? booking.quotedPrice;

  // Mirrors Mobile TechnicianWorkflowValidator.canCustomerCancel & canCustomerReschedule
  const hasArrived = (booking.workUpdates ?? []).some(
    (w) => w.kind.toUpperCase() === "ARRIVED"
  );
  const canAccept = booking.status === "COMPLETED_PENDING_ACCEPTANCE";
  const canOpenDispute = ["COMPLETED_PENDING_ACCEPTANCE", "ACCEPTED"].includes(booking.status);
  const canCancel = ["REQUESTED", "ASSIGNED"].includes(booking.status) && !hasArrived;
  const canReschedule =
    ["REQUESTED", "ASSIGNED", "WAITING_FOR_PARTS"].includes(booking.status) &&
    (booking.status !== "ASSIGNED" || !hasArrived) &&
    (booking.rescheduleCount ?? 0) < 2 &&
    !booking.pendingRescheduleStart;

  const resolvedIssueMedia = issueMediaQueries
    .map((q) => q.data)
    .filter((m): m is { mediaId: string; url: string } => Boolean(m?.url));

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/bookings"
        className="inline-flex w-fit items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Quay lại danh sách lịch hẹn
      </Link>

      {/* Pending Reschedule Banner */}
      {booking.pendingRescheduleStart ? (
        <Alert>
          <AlertCircle className="size-4" />
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>
              Đang chờ xác nhận đổi lịch sang{" "}
              <strong>{formatDateTime(booking.pendingRescheduleStart)}</strong>
              {booking.pendingRescheduleReason ? ` (${booking.pendingRescheduleReason})` : ""}.
            </span>
            {booking.pendingRescheduleBy === "PROVIDER" ? (
              <span className="flex items-center gap-2">
                <Button
                  size="sm"
                  onClick={() => confirmRescheduleMut.mutate(true)}
                  disabled={confirmRescheduleMut.isPending}
                >
                  Đồng ý đổi lịch
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => confirmRescheduleMut.mutate(false)}
                  disabled={confirmRescheduleMut.isPending}
                >
                  Từ chối
                </Button>
              </span>
            ) : null}
          </AlertDescription>
        </Alert>
      ) : null}

      {/* Summary card */}
      <Card>
        <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge
                status={
                  booking.status === "REQUESTED" && booking.providerId
                    ? "Chờ đơn vị điều phối KTV"
                    : booking.status
                }
                domain="booking"
              />
              {booking.assignmentStatus ? <StatusBadge status={booking.assignmentStatus} /> : null}
              <span className="font-mono text-xs text-muted-foreground">
                {booking.bookingCode || booking.id.slice(0, 8)}
              </span>
            </div>
            <h1 className="text-xl font-bold">
              {formatBookingServiceName(booking.serviceName ?? "") || "Dịch vụ HomeCare"}
            </h1>
            {booking.providerName ? (
              <p className="text-sm text-muted-foreground">Nhà cung cấp: {booking.providerName}</p>
            ) : null}
            {price != null && price > 0 ? (
              <p className="text-lg font-bold text-primary-text tabular-nums">{formatVnd(price)}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw
                data-icon="inline-start"
                className={isFetching ? "animate-spin" : undefined}
              />
              Làm mới
            </Button>
            {canAccept ? (
              <>
                <Button size="sm" onClick={() => acceptMut.mutate()} disabled={acceptMut.isPending}>
                  <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                  Nghiệm thu hoàn tất
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setRevisionOpen(true)}
                  disabled={revisionMut.isPending}
                >
                  <RotateCcw data-icon="inline-start" aria-hidden="true" />
                  Yêu cầu sửa lại
                </Button>
              </>
            ) : null}
            {canOpenDispute ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDisputeOpen(true)}
                disabled={disputeMut.isPending}
              >
                <AlertCircle data-icon="inline-start" aria-hidden="true" />
                Mở tranh chấp
              </Button>
            ) : null}
            {canReschedule ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setRescheduleOpen(true)}
              >
                <CalendarClock data-icon="inline-start" aria-hidden="true" />
                Đổi lịch
              </Button>
            ) : null}
            {canCancel ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => cancelMut.mutate()}
                disabled={cancelMut.isPending}
                className="text-destructive-text hover:text-destructive-text"
              >
                <XCircle data-icon="inline-start" aria-hidden="true" />
                Hủy lịch
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {/* Details */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Thông tin lịch hẹn</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarCheck className="size-3.5" aria-hidden="true" />
              Thời gian hẹn
            </p>
            <p className="font-medium">
              {booking.preferredStart ? formatDateTime(booking.preferredStart) : "Chưa xếp giờ"}
              {booking.preferredEnd ? ` — ${formatDateTime(booking.preferredEnd)}` : ""}
            </p>
          </div>
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <User className="size-3.5" aria-hidden="true" />
              Kỹ thuật viên phụ trách
            </p>
            <p className="font-medium">{booking.assignedTechnicianName || "Đang điều phối"}</p>
          </div>
          <div className="space-y-1 sm:col-span-2">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <MapPin className="size-3.5" aria-hidden="true" />
              Địa chỉ thực hiện
            </p>
            <p className="font-medium">{addressText}</p>
          </div>
          {booking.notes ? (
            <div className="space-y-1 sm:col-span-2">
              <p className="text-xs text-muted-foreground">Mô tả sự cố</p>
              <p className="whitespace-pre-line text-muted-foreground">{booking.notes}</p>
            </div>
          ) : null}
          {resolvedIssueMedia.length > 0 ? (
            <div className="space-y-2 sm:col-span-2">
              <p className="text-xs text-muted-foreground">Ảnh sự cố đã gửi</p>
              <div className="flex flex-wrap gap-2">
                {resolvedIssueMedia.map((m) => (
                  <a
                    key={m.mediaId}
                    href={m.url}
                    target="_blank"
                    rel="noreferrer"
                    className="overflow-hidden rounded-md border border-border"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={m.url}
                      alt="Ảnh sự cố khách hàng gửi"
                      loading="lazy"
                      className="h-24 w-32 object-cover"
                    />
                  </a>
                ))}
              </div>
            </div>
          ) : null}
          {booking.completionSummary ? (
            <div className="space-y-1 sm:col-span-2">
              <p className="text-xs text-muted-foreground">Tóm tắt nghiệm thu từ kỹ thuật viên</p>
              <p className="rounded-lg bg-surface-secondary p-3 text-foreground">
                {booking.completionSummary}
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* Work updates, Extra Cost Approval & Evidence */}
      {booking.workUpdates && booking.workUpdates.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tiến độ & ảnh thi công</CardTitle>
            <CardDescription>Các cập nhật, phát sinh chi phí và ảnh bằng chứng từ kỹ thuật viên.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {booking.workUpdates.map((wu) => {
              const hasExtraCost = typeof wu.extraCost === "number" && wu.extraCost > 0;
              const pendingExtraApproval =
                hasExtraCost && wu.extraCostStatus === "PENDING_APPROVAL";
              return (
                <div key={wu.id} className="rounded-lg border border-border-subtle p-3.5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={wu.kind} />
                      {hasExtraCost ? (
                        <Badge variant="warning" className="tabular-nums">
                          Phát sinh +{formatVnd(wu.extraCost!)}
                        </Badge>
                      ) : null}
                      {wu.extraCostStatus && wu.extraCostStatus !== "PENDING_APPROVAL" ? (
                        <StatusBadge status={wu.extraCostStatus} />
                      ) : null}
                    </div>
                    {wu.createdAt ? (
                      <span className="text-muted-foreground">{formatDateTime(wu.createdAt)}</span>
                    ) : null}
                  </div>
                  {wu.note ? <p className="mt-2 text-muted-foreground">{wu.note}</p> : null}

                  {pendingExtraApproval ? (
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-xs">
                      <span className="font-medium text-foreground">
                        Kỹ thuật viên đề xuất chi phí phát sinh{" "}
                        <strong className="tabular-nums">{formatVnd(wu.extraCost!)}</strong>
                      </span>
                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={extraCostMut.isPending}
                          onClick={() =>
                            extraCostMut.mutate({ updateId: wu.id, approved: false })
                          }
                          className="h-7 text-xs text-destructive-text hover:text-destructive-text"
                        >
                          Từ chối
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={extraCostMut.isPending}
                          onClick={() =>
                            extraCostMut.mutate({ updateId: wu.id, approved: true })
                          }
                          className="h-7 text-xs"
                        >
                          Đồng ý chi phí
                        </Button>
                      </div>
                    </div>
                  ) : null}

                  {wu.evidence && wu.evidence.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      {wu.evidence.map((ev) =>
                        ev.signedUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            key={ev.id}
                            src={ev.signedUrl}
                            alt="Ảnh minh chứng thi công"
                            loading="lazy"
                            className="h-24 w-32 rounded-md border border-border object-cover"
                          />
                        ) : null
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </CardContent>
        </Card>
      ) : null}

      {/* Service Review Section */}
      {reviewEligibility?.existingReview ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Đánh giá của bạn</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-1 text-sm font-semibold">
              <Star className="size-4 fill-amber-400 text-amber-400" aria-hidden="true" />
              <span>{reviewEligibility.existingReview.rating}/5</span>
            </div>
            {reviewEligibility.existingReview.comment ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {reviewEligibility.existingReview.comment}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : reviewEligibility?.eligible ? (
        <Card className="border-primary/40">
          <CardHeader>
            <CardTitle className="text-base">Đánh giá chất lượng dịch vụ</CardTitle>
            <CardDescription>
              Chia sẻ trải nghiệm của bạn để giúp cải thiện chất lượng đối tác HomeCare.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Chọn số sao">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={rating === star}
                  aria-label={`${star} sao`}
                  onClick={() => setRating(star)}
                  className="rounded-md p-1 transition-transform hover:scale-110 cursor-pointer"
                >
                  <Star
                    className={`size-6 ${
                      star <= rating
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted-foreground/40"
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-medium text-foreground">{rating}/5 sao</span>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="svc-review-comment">Nhận xét</Label>
              <Textarea
                id="svc-review-comment"
                rows={3}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Kỹ thuật viên đến đúng giờ, làm việc cẩn thận..."
              />
            </div>

            <Button
              type="button"
              onClick={() => reviewMut.mutate()}
              disabled={reviewMut.isPending}
            >
              {reviewMut.isPending ? "Đang gửi..." : "Gửi đánh giá"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Reschedule Dialog */}
      <Dialog open={rescheduleOpen} onOpenChange={setRescheduleOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Đổi lịch hẹn</DialogTitle>
            <DialogDescription>
              Chọn ngày và khung giờ mới (tối đa 2 lần đổi lịch trước khi kỹ thuật viên đến).
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label>Chọn ngày mới (trong {MAX_BOOKING_HORIZON_DAYS} ngày tới)</Label>
                <Input
                  type="date"
                  aria-label="Chọn ngày đổi lịch bất kỳ"
                  min={dateBounds.minIsoDate}
                  max={dateBounds.maxIsoDate}
                  value={rescheduleIsoDate}
                  onChange={(e) => {
                    if (e.target.value) {
                      setRescheduleIsoDate(e.target.value);
                      setRescheduleSlotIdx(0);
                    }
                  }}
                  className="h-8 w-36 text-xs"
                />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {rescheduleDays.map((day) => (
                  <button
                    key={day.isoDate}
                    type="button"
                    onClick={() => {
                      setRescheduleIsoDate(day.isoDate);
                      setRescheduleSlotIdx(0);
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                      rescheduleIsoDate === day.isoDate
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-surface text-foreground hover:bg-secondary"
                    )}
                  >
                    {day.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Chọn giờ bắt đầu</Label>
              {rescheduleSlots.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Hôm nay đã hết khung giờ. Vui lòng chọn ngày khác.
                </p>
              ) : (
                <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">
                  {rescheduleSlots.map((slot, idx) => (
                    <button
                      key={slot.label}
                      type="button"
                      onClick={() => setRescheduleSlotIdx(idx)}
                      className={cn(
                        "rounded-lg border px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors cursor-pointer",
                        (rescheduleSlots[rescheduleSlotIdx] ?? rescheduleSlots[0])?.label ===
                          slot.label
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-surface text-foreground hover:bg-secondary"
                      )}
                    >
                      {slot.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {rescheduleWindow ? (
              <p className="text-xs text-muted-foreground">
                Khung giờ đề xuất:{" "}
                <strong className="text-foreground tabular-nums">
                  {formatVnWindowLabel(rescheduleWindow)}
                </strong>
              </p>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="resched-reason">Lý do đổi lịch (tùy chọn)</Label>
              <Input
                id="resched-reason"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="VD: Bận việc đột xuất..."
              />
            </div>
          </div>
          <DialogFooter className="mt-5 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={rescheduleMut.isPending}
              onClick={() => setRescheduleOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={rescheduleMut.isPending || !rescheduleWindow}
              onClick={() => rescheduleMut.mutate()}
            >
              {rescheduleMut.isPending ? "Đang gửi..." : "Gửi yêu cầu đổi lịch"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request Revision Dialog */}
      <Dialog open={revisionOpen} onOpenChange={setRevisionOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Yêu cầu sửa lại</DialogTitle>
            <DialogDescription>
              Mô tả hạng mục chưa đạt yêu cầu để kỹ thuật viên kiểm tra và khắc phục trước khi nghiệm thu (tối đa 2 lần; lần thứ 3 hệ thống tự động chuyển sang tranh chấp).
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-1.5">
            <Label htmlFor="revision-reason">Nội dung cần khắc phục</Label>
            <Textarea
              id="revision-reason"
              rows={3}
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
              placeholder="VD: Máy lạnh vẫn còn rò nước ở dàn lạnh..."
            />
          </div>
          <DialogFooter className="mt-5 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={revisionMut.isPending}
              onClick={() => setRevisionOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={revisionMut.isPending || !revisionReason.trim()}
              onClick={() => revisionMut.mutate()}
            >
              {revisionMut.isPending ? "Đang gửi..." : "Gửi yêu cầu sửa lại"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Open Dispute Dialog */}
      <Dialog open={disputeOpen} onOpenChange={setDisputeOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Mở tranh chấp dịch vụ</DialogTitle>
            <DialogDescription>
              Gửi khiếu nại khi kết quả thi công hoặc chi phí chưa thỏa đáng để đơn vị cung cấp và quản trị viên HomeCare xem xét.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="dispute-reason">Lý do tranh chấp (bắt buộc)</Label>
              <Input
                id="dispute-reason"
                value={disputeReason}
                onChange={(e) => setDisputeReason(e.target.value)}
                placeholder="VD: Thiết bị vẫn lỗi sau khi sửa / chi phí phát sinh không đúng thỏa thuận"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="dispute-desc">Mô tả chi tiết (tùy chọn)</Label>
              <Textarea
                id="dispute-desc"
                rows={3}
                value={disputeDescription}
                onChange={(e) => setDisputeDescription(e.target.value)}
                placeholder="Mô tả cụ thể tình trạng thiết bị và yêu cầu hỗ trợ..."
              />
            </div>
          </div>
          <DialogFooter className="mt-5 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={disputeMut.isPending}
              onClick={() => setDisputeOpen(false)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={disputeMut.isPending || !disputeReason.trim()}
              onClick={() => disputeMut.mutate()}
            >
              {disputeMut.isPending ? "Đang gửi..." : "Gửi tranh chấp"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

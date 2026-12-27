"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  MapPin,
  RefreshCw,
  Star,
  User,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatDateTime, formatVnd } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { ErrorState } from "@/shared/ui/error-state";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";

export function CustomerBookingDetailView({ bookingId }: { bookingId: string }) {
  const queryClient = useQueryClient();
  const [rating, setRating] = React.useState(5);
  const [comment, setComment] = React.useState("");

  const { data: booking, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-booking", bookingId],
    queryFn: () => customerClientApi.getBooking(bookingId),
    refetchOnWindowFocus: true,
  });

  const { data: reviewEligibility, refetch: refetchReview } = useQuery({
    queryKey: ["service-review-eligibility", bookingId],
    queryFn: () => customerClientApi.getServiceReviewEligibility(bookingId),
    enabled: Boolean(booking && ["ACCEPTED", "COMPLETED"].includes(booking.status)),
    retry: false,
  });

  const acceptMut = useMutation({
    mutationFn: () => customerClientApi.acceptCompletion(bookingId, booking?.version),
    onSuccess: () => {
      toast.success("Đã nghiệm thu hoàn tất dịch vụ");
      void queryClient.invalidateQueries({ queryKey: ["customer-booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
      void refetchReview();
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể nghiệm thu"),
  });

  const cancelMut = useMutation({
    mutationFn: () =>
      customerClientApi.cancelBooking(bookingId, "Khách hàng hủy từ Web", booking?.version),
    onSuccess: () => {
      toast.success("Đã hủy lịch hẹn");
      void queryClient.invalidateQueries({ queryKey: ["customer-booking", bookingId] });
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể hủy lịch"),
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
  const canAccept = booking.status === "COMPLETED_PENDING_ACCEPTANCE";
  const canCancel = ["REQUESTED", "ASSIGNED", "CONFIRMED"].includes(booking.status);

  return (
    <div className="flex flex-col gap-6">
      <Link
        href="/bookings"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden="true" />
        Quay lại danh sách lịch hẹn
      </Link>

      {/* Summary card */}
      <Card>
        <CardContent className="flex flex-col gap-4 py-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={booking.status} domain="booking" />
              {booking.assignmentStatus ? <StatusBadge status={booking.assignmentStatus} /> : null}
              <span className="font-mono text-xs text-muted-foreground">
                {booking.bookingCode || booking.id.slice(0, 8)}
              </span>
            </div>
            <h1 className="text-xl font-bold">{booking.serviceName || "Dịch vụ HomeCare"}</h1>
            {booking.providerName ? (
              <p className="text-sm text-muted-foreground">Nhà cung cấp: {booking.providerName}</p>
            ) : null}
            {price != null && price > 0 ? (
              <p className="text-lg font-bold text-primary-text tabular-nums">{formatVnd(price)}</p>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
              Làm mới
            </Button>
            {canAccept ? (
              <Button size="sm" onClick={() => acceptMut.mutate()} disabled={acceptMut.isPending}>
                <CheckCircle2 data-icon="inline-start" aria-hidden="true" />
                Nghiệm thu hoàn tất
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
              <p className="text-xs text-muted-foreground">Ghi chú yêu cầu</p>
              <p className="text-muted-foreground">{booking.notes}</p>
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

      {/* Work updates & Evidence */}
      {booking.workUpdates && booking.workUpdates.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tiến độ & ảnh thi công</CardTitle>
            <CardDescription>Các cập nhật và ảnh bằng chứng từ kỹ thuật viên.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {booking.workUpdates.map((wu) => (
              <div key={wu.id} className="rounded-lg border border-border-subtle p-3.5 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <StatusBadge status={wu.kind} />
                  {wu.createdAt ? (
                    <span className="text-muted-foreground">{formatDateTime(wu.createdAt)}</span>
                  ) : null}
                </div>
                {wu.note ? <p className="mt-2 text-muted-foreground">{wu.note}</p> : null}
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
            ))}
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
                  className="rounded-md p-1 transition-transform hover:scale-110"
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
    </div>
  );
}

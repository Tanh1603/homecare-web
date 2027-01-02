"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CreditCard, RefreshCw, RotateCcw, Star } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatDateTime, formatVnd } from "@/shared/lib/utils";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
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
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";
import { Textarea } from "@/shared/ui/textarea";

const PAYMENT_METHOD_LABELS: Readonly<Record<string, string>> = {
  COD: "Thanh toán khi nhận hàng (COD)",
  VNPAY: "VNPay",
};

interface SelectedLine {
  id: string;
  productId: string;
  productName?: string | null;
  quantity: number;
}

export function CustomerOrderDetailView({
  orderId,
  paymentReturnNotice,
}: {
  orderId: string;
  paymentReturnNotice?: boolean;
}) {
  const [reviewLine, setReviewLine] = React.useState<SelectedLine | null>(null);
  const [reviewRating, setReviewRating] = React.useState(5);
  const [reviewComment, setReviewComment] = React.useState("");

  const [returnLine, setReturnLine] = React.useState<SelectedLine | null>(null);
  const [returnType, setReturnType] = React.useState("DEFECTIVE");
  const [returnQty, setReturnQty] = React.useState(1);
  const [returnReason, setReturnReason] = React.useState("");

  const [reconcilingUntil] = React.useState<number>(() =>
    paymentReturnNotice ? Date.now() + 30_000 : 0
  );
  const [reconcileWindowActive, setReconcileWindowActive] = React.useState(
    Boolean(paymentReturnNotice)
  );

  const { data: order, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-order", orderId],
    queryFn: () => customerClientApi.getOrder(orderId),
    refetchOnWindowFocus: true,
    refetchInterval: (query) => {
      if (!paymentReturnNotice) return false;
      const st = query.state.data?.paymentStatus;
      if (st === "PAID" || st === "SUCCEEDED") return false;
      if (Date.now() > reconcilingUntil) return false;
      return 3000;
    },
  });

  React.useEffect(() => {
    if (!paymentReturnNotice) return;
    const remaining = Math.max(0, reconcilingUntil - Date.now());
    const timer = window.setTimeout(
      () => setReconcileWindowActive(false),
      remaining + 100
    );
    return () => window.clearTimeout(timer);
  }, [paymentReturnNotice, reconcilingUntil]);

  const { data: returns = [], refetch: refetchReturns } = useQuery({
    queryKey: ["customer-order-returns", orderId],
    queryFn: () => customerClientApi.listOrderReturns(orderId),
    enabled: Boolean(order),
    retry: false,
  });

  const retryPaymentMut = useMutation({
    mutationFn: () => {
      const returnUrl = `${window.location.origin}/orders/${encodeURIComponent(orderId)}?paymentReturn=1`;
      return customerClientApi.createPaymentAttempt(
        orderId,
        `web-pay-${crypto.randomUUID()}`,
        returnUrl
      );
    },
    onSuccess: (res) => {
      if (res.paymentUrl) {
        window.location.assign(res.paymentUrl);
      } else {
        toast.info("Đã tạo yêu cầu thanh toán, vui lòng làm mới để kiểm tra trạng thái.");
        void refetch();
      }
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể khởi tạo thanh toán VNPay"),
  });

  const reviewMut = useMutation({
    mutationFn: () => {
      if (!reviewLine) throw new Error("Thiếu thông tin sản phẩm");
      if (!reviewComment.trim()) throw new Error("Vui lòng nhập nhận xét sản phẩm");
      return customerClientApi.createProductReview(reviewLine.productId, {
        orderLineId: reviewLine.id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Cảm ơn bạn đã gửi đánh giá sản phẩm!");
      setReviewLine(null);
      setReviewComment("");
      setReviewRating(5);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể gửi đánh giá sản phẩm"),
  });

  const returnMut = useMutation({
    mutationFn: () => {
      if (!returnLine) throw new Error("Thiếu thông tin dòng hàng");
      if (!returnReason.trim()) throw new Error("Vui lòng nhập lý do hoàn trả");
      return customerClientApi.createOrderLineReturn(orderId, returnLine.id, {
        returnType,
        quantity: Math.max(1, Math.min(returnQty, returnLine.quantity)),
        reason: returnReason.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Đã gửi yêu cầu hoàn trả. Cửa hàng sẽ xem xét và phản hồi.");
      setReturnLine(null);
      setReturnReason("");
      void refetchReturns();
      void refetch();
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể tạo yêu cầu hoàn trả"),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-48 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !order) {
    return (
      <ErrorState
        title="Không tìm thấy đơn hàng"
        message="Đơn hàng không tồn tại hoặc bạn không có quyền xem."
        onRetry={() => refetch()}
      />
    );
  }

  const isPaid =
    order.paymentStatus === "PAID" || order.paymentStatus === "SUCCEEDED";
  const isActivelyReconciling =
    Boolean(paymentReturnNotice) && !isPaid && reconcileWindowActive;

  const canRetryVnpay =
    order.paymentMethod === "VNPAY" &&
    !isPaid &&
    !isActivelyReconciling &&
    !["CANCELLED", "COMPLETED"].includes(order.status);

  const canReviewOrReturn = ["DELIVERED", "COMPLETED"].includes(order.status.toUpperCase());

  return (
    <div className="flex flex-col gap-6">
      {paymentReturnNotice ? (
        <Alert>
          <AlertCircle />
          <AlertDescription>
            {isPaid
              ? "Thanh toán VNPAY đã được hệ thống HomeCare xác nhận thành công."
              : isActivelyReconciling
                ? "Đang xác minh thanh toán với hệ thống HomeCare (tự động cập nhật mỗi 3 giây)..."
                : "Trạng thái thanh toán đang được đối soát với hệ thống HomeCare. Nhấn \"Làm mới\" để kiểm tra lại hoặc thực hiện thanh toán lại nếu giao dịch chưa hoàn tất."}
          </AlertDescription>
        </Alert>
      ) : null}

      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={order.status} />
              {order.paymentStatus ? <StatusBadge status={order.paymentStatus} /> : null}
            </div>
            <p className="text-sm text-muted-foreground">
              Mã đơn: <span className="font-mono text-foreground">{order.orderCode || order.id}</span>
            </p>
            <p className="text-xs text-muted-foreground">
              Cửa hàng: {order.merchantName || "HomeCare"} · Phương thức:{" "}
              {order.paymentMethod
                ? (PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod)
                : "—"}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
              Làm mới
            </Button>
            {canRetryVnpay ? (
              <Button
                size="sm"
                onClick={() => retryPaymentMut.mutate()}
                disabled={retryPaymentMut.isPending}
              >
                <CreditCard data-icon="inline-start" />
                {retryPaymentMut.isPending ? "Đang chuyển hướng..." : "Thanh toán lại VNPay"}
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Sản phẩm trong đơn</CardTitle>
          <CardDescription>Chi tiết từng mặt hàng và tổng thanh toán.</CardDescription>
        </CardHeader>
        <CardContent>
          {!order.lines || order.lines.length === 0 ? (
            <p className="text-sm text-muted-foreground">Không có thông tin chi tiết dòng hàng.</p>
          ) : (
            <ul className="divide-y divide-border">
              {order.lines.map((line) => (
                <li
                  key={line.id}
                  className="flex flex-col gap-2 py-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <Link
                      href={`/products/${line.productId}`}
                      className="font-medium hover:text-primary-text"
                    >
                      {line.productName || line.productId}
                    </Link>
                    <p className="text-xs text-muted-foreground">
                      SL: {line.quantity} × {formatVnd(line.unitPrice)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold tabular-nums">
                      {formatVnd(line.unitPrice * line.quantity)}
                    </p>
                    {canReviewOrReturn ? (
                      <>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            setReviewLine(line);
                            setReviewRating(5);
                            setReviewComment("");
                          }}
                          className="h-8 gap-1 text-xs"
                        >
                          <Star className="size-3.5" aria-hidden="true" />
                          Đánh giá
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setReturnLine(line);
                            setReturnQty(1);
                            setReturnReason("");
                          }}
                          className="h-8 gap-1 text-xs text-muted-foreground hover:text-foreground"
                        >
                          <RotateCcw className="size-3.5" aria-hidden="true" />
                          Hoàn trả
                        </Button>
                      </>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        <Separator />
        <CardFooter className="flex items-center justify-between pt-4">
          <span className="font-medium">Tổng thanh toán</span>
          <span className="text-lg font-bold text-primary-text tabular-nums">
            {formatVnd(order.totalAmount)}
          </span>
        </CardFooter>
      </Card>

      {order.installOfferingId || order.installBookingId ? (
        <Card className="border-primary/30">
          <CardHeader>
            <CardTitle className="text-base">Dịch vụ lắp đặt kèm theo</CardTitle>
            <CardDescription>
              Lịch lắp đặt được tách thành vòng đời dịch vụ độc lập sau khi đơn hàng được xác nhận.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {order.installEntitlementStatus ? (
                  <StatusBadge status={order.installEntitlementStatus} />
                ) : null}
                {typeof order.installAmount === "number" && order.installAmount > 0 ? (
                  <span className="font-semibold text-primary-text tabular-nums">
                    Phí lắp đặt: {formatVnd(order.installAmount)}
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-muted-foreground">
                {order.installBookingId
                  ? `Mã lịch lắp đặt: #${order.installBookingId.slice(0, 8)}`
                  : "Lịch lắp đặt sẽ tự động khởi tạo khi đơn hàng đủ điều kiện thanh toán/xác nhận."}
              </p>
            </div>
            {order.installBookingId ? (
              <Button asChild size="sm">
                <Link href={`/bookings/${order.installBookingId}`}>
                  Xem lịch lắp đặt
                </Link>
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {returns.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Yêu cầu hoàn trả ({returns.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {returns.map((ret) => (
              <div
                key={ret.id}
                className="flex flex-col gap-1.5 rounded-lg border border-border-subtle p-3.5 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusBadge status={ret.status} domain="return" />
                  {ret.createdAt ? (
                    <span className="text-xs text-muted-foreground">
                      {formatDateTime(ret.createdAt)}
                    </span>
                  ) : null}
                </div>
                {ret.reason ? <p className="text-muted-foreground">{ret.reason}</p> : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <div>
        <Button asChild size="sm" variant="outline">
          <Link href="/orders">← Quay lại danh sách đơn hàng</Link>
        </Button>
      </div>

      {/* Product Review Dialog */}
      <Dialog open={Boolean(reviewLine)} onOpenChange={(o) => !o && setReviewLine(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Đánh giá sản phẩm</DialogTitle>
            <DialogDescription>
              {reviewLine?.productName || "Chia sẻ trải nghiệm sử dụng sản phẩm này."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Chọn số sao">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  role="radio"
                  aria-checked={reviewRating === star}
                  aria-label={`${star} sao`}
                  onClick={() => setReviewRating(star)}
                  className="rounded-md p-1 transition-transform hover:scale-110"
                >
                  <Star
                    className={`size-6 ${
                      star <= reviewRating
                        ? "fill-amber-400 text-amber-400"
                        : "text-muted-foreground/40"
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-medium">{reviewRating}/5 sao</span>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="prod-review-comment">Nhận xét</Label>
              <Textarea
                id="prod-review-comment"
                rows={3}
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Sản phẩm đúng mô tả, đóng gói cẩn thận..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={reviewMut.isPending}
              onClick={() => setReviewLine(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={reviewMut.isPending}
              onClick={() => reviewMut.mutate()}
            >
              {reviewMut.isPending ? "Đang gửi..." : "Gửi đánh giá"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Order Line Return Dialog */}
      <Dialog open={Boolean(returnLine)} onOpenChange={(o) => !o && setReturnLine(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Yêu cầu hoàn trả sản phẩm</DialogTitle>
            <DialogDescription>
              {returnLine?.productName || "Nhập lý do để cửa hàng hỗ trợ hoàn trả."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="ret-type">Loại yêu cầu</Label>
              <NativeSelect
                id="ret-type"
                value={returnType}
                onChange={(e) => setReturnType(e.target.value)}
              >
                <NativeSelectOption value="DEFECTIVE">Sản phẩm lỗi kỹ thuật</NativeSelectOption>
                <NativeSelectOption value="DAMAGED">Hư hỏng khi vận chuyển</NativeSelectOption>
                <NativeSelectOption value="WRONG_ITEM">Giao sai sản phẩm</NativeSelectOption>
                <NativeSelectOption value="CHANGE_OF_MIND">Đổi ý / Không còn nhu cầu</NativeSelectOption>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ret-qty">Số lượng hoàn trả (tối đa {returnLine?.quantity ?? 1})</Label>
              <Input
                id="ret-qty"
                type="number"
                min={1}
                max={returnLine?.quantity ?? 1}
                value={returnQty}
                onChange={(e) => setReturnQty(Number(e.target.value) || 1)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ret-reason">Mô tả lý do</Label>
              <Textarea
                id="ret-reason"
                rows={3}
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                placeholder="Mô tả chi tiết tình trạng sản phẩm..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={returnMut.isPending}
              onClick={() => setReturnLine(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={returnMut.isPending}
              onClick={() => returnMut.mutate()}
            >
              {returnMut.isPending ? "Đang gửi..." : "Gửi yêu cầu"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

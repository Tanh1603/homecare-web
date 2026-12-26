"use client";

import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { AlertCircle, CreditCard, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/shared/lib/utils";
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
import { ErrorState } from "@/shared/ui/error-state";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";

const PAYMENT_METHOD_LABELS: Readonly<Record<string, string>> = {
  COD: "Thanh toán khi nhận hàng (COD)",
  VNPAY: "VNPay",
};

export function CustomerOrderDetailView({
  orderId,
  paymentReturnNotice,
}: {
  orderId: string;
  paymentReturnNotice?: boolean;
}) {
  const { data: order, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-order", orderId],
    queryFn: () => customerClientApi.getOrder(orderId),
    refetchOnWindowFocus: true,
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

  const canRetryVnpay =
    order.paymentMethod === "VNPAY" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "SUCCEEDED" &&
    !["CANCELLED", "COMPLETED"].includes(order.status);

  return (
    <div className="flex flex-col gap-6">
      {paymentReturnNotice ? (
        <Alert>
          <AlertCircle />
          <AlertDescription>
            Trạng thái thanh toán đang được đối soát trực tiếp với hệ thống HomeCare.
            Vui lòng không dựa vào tham số chuyển hướng trình duyệt; nhấn &quot;Làm mới&quot; để cập nhật trạng thái mới nhất từ máy chủ.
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
                <li key={line.id} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <div>
                    <p className="font-medium">{line.productName || line.productId}</p>
                    <p className="text-xs text-muted-foreground">
                      SL: {line.quantity} × {formatVnd(line.unitPrice)}
                    </p>
                  </div>
                  <p className="font-semibold">{formatVnd(line.unitPrice * line.quantity)}</p>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
        <Separator />
        <CardFooter className="flex items-center justify-between pt-4">
          <span className="font-medium">Tổng thanh toán</span>
          <span className="text-lg font-bold text-primary">{formatVnd(order.totalAmount)}</span>
        </CardFooter>
      </Card>

      <div>
        <Button asChild size="sm" variant="outline">
          <Link href="/orders">← Quay lại danh sách đơn hàng</Link>
        </Button>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { useMutation, useQuery } from "@tanstack/react-query";
import { CreditCard, RefreshCw, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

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
    mutationFn: () =>
      customerClientApi.createPaymentAttempt(orderId, `web-pay-${crypto.randomUUID()}`),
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
    return <p className="text-sm text-muted-foreground">Đang tải chi tiết đơn hàng…</p>;
  }

  if (isError || !order) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-surface p-6 text-center space-y-3">
        <p className="text-sm text-destructive">Không tìm thấy đơn hàng hoặc bạn không có quyền xem.</p>
        <div className="flex justify-center gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()}>
            Thử lại
          </Button>
          <Button asChild size="sm">
            <Link href="/orders">Quay lại danh sách</Link>
          </Button>
        </div>
      </div>
    );
  }

  const canRetryVnpay =
    order.paymentMethod === "VNPAY" &&
    order.paymentStatus !== "PAID" &&
    order.paymentStatus !== "SUCCEEDED" &&
    !["CANCELLED", "COMPLETED"].includes(order.status);

  return (
    <div className="space-y-6">
      {paymentReturnNotice ? (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <p>
            Trạng thái thanh toán đang được đối soát trực tiếp với hệ thống HomeCare.
            Vui lòng không dựa vào tham số chuyển hướng trình duyệt; nhấn &quot;Làm mới&quot; để cập nhật trạng thái mới nhất từ máy chủ.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">{order.status}</Badge>
            {order.paymentStatus ? <Badge variant="outline">{order.paymentStatus}</Badge> : null}
          </div>
          <p className="text-sm text-muted-foreground">
            Mã đơn: <span className="font-mono text-foreground">{order.orderCode || order.id}</span>
          </p>
          <p className="text-xs text-muted-foreground">
            Cửa hàng: {order.merchantName || "HomeCare"} · Phương thức: {order.paymentMethod || "—"}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
          {canRetryVnpay ? (
            <Button
              size="sm"
              onClick={() => retryPaymentMut.mutate()}
              disabled={retryPaymentMut.isPending}
            >
              <CreditCard className="size-3.5" />
              {retryPaymentMut.isPending ? "Đang chuyển hướng..." : "Thanh toán lại VNPay"}
            </Button>
          ) : null}
        </div>
      </div>

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="text-base font-semibold">Sản phẩm trong đơn</h2>
        {!order.lines || order.lines.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Không có thông tin chi tiết dòng hàng.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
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
        <div className="mt-4 flex items-center justify-between border-t border-border pt-4">
          <span className="font-medium">Tổng thanh toán</span>
          <span className="text-lg font-bold text-primary">{formatVnd(order.totalAmount)}</span>
        </div>
      </section>
    </div>
  );
}

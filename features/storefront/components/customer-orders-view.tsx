"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Package, RefreshCw } from "lucide-react";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatDateTime, formatVnd } from "@/shared/lib/utils";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const PAYMENT_METHOD_LABELS: Readonly<Record<string, string>> = {
  COD: "Thanh toán khi nhận hàng (COD)",
  VNPAY: "VNPay",
};

export function CustomerOrdersView() {
  const { data: orders = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => customerClientApi.listOrders(),
    refetchOnWindowFocus: true,
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Không thể tải đơn hàng"
        message="Vui lòng kiểm tra kết nối và thử lại."
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
          Làm mới
        </Button>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={Package}
          title="Chưa có đơn hàng nào"
          description="Khám phá linh kiện và thiết bị gia đình chính hãng trên HomeCare."
          action={
            <Button asChild size="sm">
              <Link href="/products">Khám phá sản phẩm</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {orders.map((order) => (
            <Link key={order.id} href={`/orders/${order.id}`} className="block">
              <Card className="transition-colors hover:border-primary/50">
                <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={order.status} />
                      {order.paymentStatus ? (
                        <StatusBadge status={order.paymentStatus} />
                      ) : null}
                      <span className="font-mono text-xs text-muted-foreground">
                        {order.orderCode || order.id.slice(0, 8)}
                      </span>
                    </div>
                    <p className="font-semibold">
                      {order.merchantName || "Cửa hàng HomeCare"}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {order.createdAt ? formatDateTime(order.createdAt) : "Vừa tạo"}
                      {order.paymentMethod
                        ? ` · ${PAYMENT_METHOD_LABELS[order.paymentMethod] ?? order.paymentMethod}`
                        : ""}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-base font-bold text-primary">
                      {formatVnd(order.totalAmount)}
                    </p>
                    <p className="text-xs text-muted-foreground">Xem chi tiết →</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

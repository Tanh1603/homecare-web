"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Package, RefreshCw } from "lucide-react";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

export function CustomerOrdersView() {
  const { data: orders = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => customerClientApi.listOrders(),
    refetchOnWindowFocus: true,
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Đang tải danh sách đơn hàng…</p>;
  }

  if (isError) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-surface p-6 text-center space-y-3">
        <p className="text-sm text-destructive">Không thể tải đơn hàng. Vui lòng thử lại.</p>
        <Button size="sm" variant="outline" onClick={() => refetch()}>
          Thử lại
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center space-y-3">
          <Package className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Bạn chưa có đơn hàng nào.</p>
          <Button asChild size="sm">
            <Link href="/products">Khám phá sản phẩm</Link>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <Link
              key={order.id}
              href={`/orders/${order.id}`}
              className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{order.status}</Badge>
                  {order.paymentStatus ? (
                    <Badge variant="outline">{order.paymentStatus}</Badge>
                  ) : null}
                  <span className="text-xs text-muted-foreground">
                    {order.orderCode || order.id.slice(0, 8)}
                  </span>
                </div>
                <p className="mt-2 font-semibold">
                  {order.merchantName || "Cửa hàng HomeCare"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {order.createdAt
                    ? new Date(order.createdAt).toLocaleString("vi-VN")
                    : "Vừa tạo"}
                  {order.paymentMethod ? ` · ${order.paymentMethod}` : ""}
                </p>
              </div>
              <div className="text-right">
                <p className="text-base font-bold text-primary">
                  {formatVnd(order.totalAmount)}
                </p>
                <p className="text-xs text-muted-foreground">Xem chi tiết →</p>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

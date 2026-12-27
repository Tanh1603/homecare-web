"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Package, RefreshCw, Search } from "lucide-react";
import {
  customerClientApi,
  type OrderSummary,
} from "@/features/storefront/api/storefront.client";
import { cn, formatDateTime, formatVnd } from "@/shared/lib/utils";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

const PAYMENT_METHOD_LABELS: Readonly<Record<string, string>> = {
  COD: "Thanh toán khi nhận hàng (COD)",
  VNPAY: "VNPay",
};

type OrderStatusTab =
  | "ALL"
  | "AWAITING_PAYMENT"
  | "PROCESSING"
  | "SHIPPING"
  | "COMPLETED"
  | "CANCELLED";

function matchesOrderTab(order: OrderSummary, tab: OrderStatusTab): boolean {
  if (tab === "ALL") return true;
  const st = order.status.toUpperCase();
  const pay = (order.paymentStatus ?? "").toUpperCase();

  switch (tab) {
    case "AWAITING_PAYMENT":
      return (
        ["AWAITING_PAYMENT", "PAYMENT_PENDING", "UNPAID"].includes(st) ||
        (order.paymentMethod === "VNPAY" &&
          ["UNPAID", "PENDING", "AWAITING_PAYMENT"].includes(pay) &&
          !["CANCELLED", "REFUNDED", "COMPLETED", "DELIVERED"].includes(st))
      );
    case "PROCESSING":
      return ["PENDING", "CREATED", "CONFIRMED", "PROCESSING", "PACKED"].includes(st);
    case "SHIPPING":
      return ["SHIPPED", "PARTIALLY_SHIPPED", "READY_FOR_PICKUP", "IN_PROGRESS"].includes(st);
    case "COMPLETED":
      return ["DELIVERED", "COMPLETED"].includes(st);
    case "CANCELLED":
      return ["CANCELLED", "REFUNDED", "REJECTED"].includes(st);
    default:
      return true;
  }
}

const ORDER_TABS: Array<{ id: OrderStatusTab; label: string }> = [
  { id: "ALL", label: "Tất cả" },
  { id: "AWAITING_PAYMENT", label: "Chờ thanh toán" },
  { id: "PROCESSING", label: "Đang xử lý" },
  { id: "SHIPPING", label: "Đang giao" },
  { id: "COMPLETED", label: "Hoàn thành" },
  { id: "CANCELLED", label: "Đã hủy / Hoàn tiền" },
];

export function CustomerOrdersView() {
  const [statusTab, setStatusTab] = React.useState<OrderStatusTab>("ALL");
  const [paymentFilter, setPaymentFilter] = React.useState<"ALL" | "COD" | "VNPAY">("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [sortBy, setSortBy] = React.useState<"newest" | "oldest" | "amount_desc">("newest");

  const { data: orders = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-orders"],
    queryFn: () => customerClientApi.listOrders(),
    refetchOnWindowFocus: true,
  });

  const tabCounts = React.useMemo(() => {
    const counts: Record<OrderStatusTab, number> = {
      ALL: orders.length,
      AWAITING_PAYMENT: 0,
      PROCESSING: 0,
      SHIPPING: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const o of orders) {
      for (const tab of ORDER_TABS) {
        if (tab.id !== "ALL" && matchesOrderTab(o, tab.id)) {
          counts[tab.id] += 1;
        }
      }
    }
    return counts;
  }, [orders]);

  const filteredOrders = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = orders.filter((order) => {
      if (!matchesOrderTab(order, statusTab)) return false;
      if (paymentFilter !== "ALL" && (order.paymentMethod ?? "").toUpperCase() !== paymentFilter) {
        return false;
      }
      if (q) {
        const hay = [
          order.orderCode,
          order.id,
          order.merchantName,
          ...(order.lines ?? []).map((l) => l.productName),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "amount_desc") return b.totalAmount - a.totalAmount;
      const ta = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const tb = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return sortBy === "oldest" ? ta - tb : tb - ta;
    });
  }, [orders, statusTab, paymentFilter, searchQuery, sortBy]);

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        <Skeleton className="h-12 w-full rounded-xl" />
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

  const hasActiveFilter =
    statusTab !== "ALL" || paymentFilter !== "ALL" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Shopee/Mobile-style Status Tabs */}
      <div
        role="tablist"
        aria-label="Lọc đơn hàng theo trạng thái"
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5"
      >
        {ORDER_TABS.map((tab) => {
          const active = statusTab === tab.id;
          const count = tabCounts[tab.id];
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-surface-secondary text-muted-foreground"
                )}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Payment Method + Sort + Refresh */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
        <div className="relative flex-1 min-w-0">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo mã đơn, cửa hàng, tên sản phẩm..."
            className="h-9 bg-surface pl-9"
          />
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
          <div className="w-full sm:w-40">
            <NativeSelect
              aria-label="Lọc phương thức thanh toán"
              value={paymentFilter}
              onChange={(e) => setPaymentFilter(e.target.value as "ALL" | "COD" | "VNPAY")}
              className="bg-surface text-xs"
            >
              <NativeSelectOption value="ALL">Mọi thanh toán</NativeSelectOption>
              <NativeSelectOption value="COD">COD</NativeSelectOption>
              <NativeSelectOption value="VNPAY">VNPay</NativeSelectOption>
            </NativeSelect>
          </div>
          <div className="w-full sm:w-36">
            <NativeSelect
              aria-label="Sắp xếp đơn hàng"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "newest" | "oldest" | "amount_desc")}
              className="bg-surface text-xs"
            >
              <NativeSelectOption value="newest">Mới nhất</NativeSelectOption>
              <NativeSelectOption value="oldest">Cũ nhất</NativeSelectOption>
              <NativeSelectOption value="amount_desc">Giá trị cao</NativeSelectOption>
            </NativeSelect>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => refetch()}
            disabled={isFetching}
            className="col-span-2 h-9 sm:col-span-1 sm:shrink-0"
          >
            <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
            Làm mới
          </Button>
        </div>
      </div>

      {filteredOrders.length === 0 ? (
        <EmptyState
          icon={Package}
          title={hasActiveFilter ? "Không có đơn hàng phù hợp bộ lọc" : "Chưa có đơn hàng nào"}
          description={
            hasActiveFilter
              ? "Thử đổi trạng thái hoặc xóa từ khóa tìm kiếm."
              : "Khám phá linh kiện và thiết bị gia đình trên HomeCare."
          }
          action={
            hasActiveFilter ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setStatusTab("ALL");
                  setPaymentFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link href="/products">Khám phá sản phẩm</Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredOrders.map((order) => (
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
                    <p className="text-base font-bold text-primary-text tabular-nums">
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

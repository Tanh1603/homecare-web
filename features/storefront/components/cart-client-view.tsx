"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2, ShoppingBag, RefreshCw, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
import { Button } from "@/shared/ui/button";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Skeleton } from "@/shared/ui/skeleton";

export function CartClientView() {
  const queryClient = useQueryClient();
  const { data: cart, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["customer-cart"],
    queryFn: () => customerClientApi.getCart(),
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  const handleConflict = (err: unknown) => {
    if (err instanceof GatewayApiError && err.errorCode === "CART_VERSION_CONFLICT") {
      toast.error("Giỏ hàng vừa được cập nhật ở thiết bị khác. Đang tải lại dữ liệu mới nhất.");
      void queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      return true;
    }
    return false;
  };

  const updateMut = useMutation({
    mutationFn: ({ itemId, quantity, expectedVersion }: { itemId: string; quantity: number; expectedVersion: number }) =>
      customerClientApi.updateCartItem(itemId, { quantity, expectedVersion }),
    onSuccess: (next) => queryClient.setQueryData(["customer-cart"], next),
    onError: (err) => {
      if (!handleConflict(err)) toast.error(err instanceof Error ? err.message : "Không thể cập nhật số lượng");
    },
  });

  const removeMut = useMutation({
    mutationFn: ({ itemId, expectedVersion }: { itemId: string; expectedVersion: number }) =>
      customerClientApi.removeCartItem(itemId, expectedVersion),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã xóa sản phẩm khỏi giỏ");
    },
    onError: (err) => {
      if (!handleConflict(err)) toast.error(err instanceof Error ? err.message : "Không thể xóa sản phẩm");
    },
  });

  const clearMut = useMutation({
    mutationFn: () => customerClientApi.clearCart(),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã làm trống giỏ hàng");
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể xóa giỏ hàng"),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle />
        <AlertDescription className="flex items-center justify-between gap-4">
          <span>{error instanceof Error ? error.message : "Không thể tải giỏ hàng."}</span>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Thử lại</Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface p-12 text-center">
        <ShoppingBag className="mx-auto size-10 text-muted-foreground" />
        <h2 className="mt-3 text-lg font-semibold">Giỏ hàng đang trống</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Giỏ hàng của bạn được đồng bộ tự động giữa Web và ứng dụng Android.
        </p>
        <Button asChild className="mt-5">
          <Link href="/products">Khám phá sản phẩm</Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-3 lg:col-span-2">
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Nhà cung cấp: <span className="font-semibold text-foreground">{cart.merchantName || "Đối tác HomeCare"}</span>
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
              Làm mới
            </Button>
            <Button size="sm" variant="ghost" className="text-destructive" onClick={() => clearMut.mutate()} disabled={clearMut.isPending}>
              Xóa tất cả
            </Button>
          </div>
        </div>

        {cart.validationIssues.length > 0 ? (
          <Alert variant="destructive">
            <AlertCircle />
            <AlertDescription>
              Một số sản phẩm trong giỏ đã hết hàng hoặc thay đổi trạng thái. Vui lòng cập nhật trước khi thanh toán.
            </AlertDescription>
          </Alert>
        ) : null}

        {cart.items.map((item) => (
          <div key={item.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <Link href={`/products/${item.productId}`} className="font-semibold text-foreground hover:text-primary">
                {item.name}
              </Link>
              <p className="mt-0.5 text-xs text-muted-foreground">
                {item.brand} · {formatVnd(item.unitPrice)} · Còn {item.availableQty}
              </p>
              {item.issues.length > 0 ? (
                <p className="mt-1 text-xs font-medium text-destructive">Cần kiểm tra tồn kho / trạng thái sản phẩm</p>
              ) : null}
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center rounded-lg border border-border">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="Giảm số lượng"
                  disabled={updateMut.isPending}
                  onClick={() => updateMut.mutate({ itemId: item.id, quantity: item.quantity - 1, expectedVersion: cart.version })}
                >
                  <Minus className="size-3.5" />
                </Button>
                <span className="w-8 text-center text-sm font-medium">{item.quantity}</span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  aria-label="Tăng số lượng"
                  disabled={updateMut.isPending || item.quantity >= item.availableQty}
                  onClick={() => updateMut.mutate({ itemId: item.id, quantity: item.quantity + 1, expectedVersion: cart.version })}
                >
                  <Plus className="size-3.5" />
                </Button>
              </div>
              <span className="w-24 text-right text-sm font-semibold text-primary">
                {formatVnd(item.lineSubtotal)}
              </span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Xóa sản phẩm"
                disabled={removeMut.isPending}
                onClick={() => removeMut.mutate({ itemId: item.id, expectedVersion: cart.version })}
              >
                <Trash2 className="size-4 text-muted-foreground hover:text-destructive" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <aside className="h-fit rounded-xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold">Tóm tắt đơn hàng</h2>
        <div className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Số lượng</span>
            <span>{cart.totalQuantity} sản phẩm</span>
          </div>
          <div className="flex justify-between border-t border-border-subtle pt-3 text-base font-bold">
            <span>Tạm tính</span>
            <span className="text-primary">{formatVnd(cart.subtotal)}</span>
          </div>
        </div>
        <Button asChild className="mt-5 w-full" disabled={cart.validationIssues.length > 0}>
          <Link href="/checkout">Tiến hành thanh toán</Link>
        </Button>
      </aside>
    </div>
  );
}

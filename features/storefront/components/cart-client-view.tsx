"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2, ShoppingBag, RefreshCw, AlertCircle, Wrench } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/shared/lib/utils";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";

export function CartClientView() {
  const queryClient = useQueryClient();
  const { data: cart, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["customer-cart"],
    queryFn: () => customerClientApi.getCart(),
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  const singleInstallableItem = React.useMemo(() => {
    if (!cart) return null;
    const installables = cart.items.filter((i) => i.installable);
    const totalInstallableQty = installables.reduce((acc, i) => acc + i.quantity, 0);
    return totalInstallableQty === 1 ? installables[0] : null;
  }, [cart]);

  const { data: affiliatedServices = [] } = useQuery({
    queryKey: ["affiliated-services", cart?.merchantId],
    queryFn: () => customerClientApi.listAffiliatedServices(cart!.merchantId!),
    enabled: Boolean(cart?.merchantId && singleInstallableItem),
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
    mutationFn: (expectedVersion: number) => customerClientApi.clearCart(expectedVersion),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã làm trống giỏ hàng");
    },
    onError: (err) => {
      if (!handleConflict(err)) toast.error(err instanceof Error ? err.message : "Không thể xóa giỏ hàng");
    },
  });

  const setInstallMut = useMutation({
    mutationFn: ({ offeringId, productId, expectedVersion }: { offeringId: string; productId: string; expectedVersion: number }) =>
      customerClientApi.setCartInstallation({ offeringId, productId, expectedVersion }),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã chọn dịch vụ lắp đặt");
    },
    onError: (err) => {
      if (!handleConflict(err)) toast.error(err instanceof Error ? err.message : "Không thể chọn dịch vụ lắp đặt");
    },
  });

  const clearInstallMut = useMutation({
    mutationFn: (expectedVersion: number) => customerClientApi.clearCartInstallation(expectedVersion),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã bỏ dịch vụ lắp đặt");
    },
    onError: (err) => {
      if (!handleConflict(err)) toast.error(err instanceof Error ? err.message : "Không thể bỏ dịch vụ lắp đặt");
    },
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-24 w-full rounded-xl" />
        <Skeleton className="h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <ErrorState
        title="Không thể tải giỏ hàng"
        message={error instanceof Error ? error.message : "Vui lòng thử lại."}
        onRetry={() => refetch()}
      />
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Giỏ hàng đang trống"
        description="Giỏ hàng của bạn được đồng bộ tự động giữa Web và ứng dụng Android."
        action={
          <Button asChild>
            <Link href="/products">Khám phá sản phẩm</Link>
          </Button>
        }
      />
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-3 lg:col-span-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            Nhà cung cấp:{" "}
            <span className="font-semibold text-foreground">
              {cart.merchantName || "Đối tác HomeCare"}
            </span>
          </p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => refetch()} disabled={isFetching}>
              <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
              Làm mới
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-destructive-text hover:text-destructive-text"
              onClick={() => clearMut.mutate(cart.version)}
              disabled={clearMut.isPending}
            >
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
          <Card key={item.id}>
            <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-1 items-center gap-3.5">
                <MediaFrame
                  src={item.imageUrl}
                  alt={item.name}
                  aspect="1/1"
                  fit="contain"
                  kind="product"
                  className="size-[72px] shrink-0 rounded-lg border border-border"
                />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/products/${item.productId}`}
                    className="font-semibold text-foreground hover:text-primary-text"
                  >
                    {item.name}
                  </Link>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.brand} · {formatVnd(item.unitPrice)} · Còn {item.availableQty}
                  </p>
                  {item.issues.length > 0 ? (
                    <p className="mt-1 text-xs font-medium text-destructive-text">
                      Cần kiểm tra tồn kho / trạng thái sản phẩm
                    </p>
                  ) : null}
                </div>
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
                    onClick={() =>
                      updateMut.mutate({
                        itemId: item.id,
                        quantity: item.quantity - 1,
                        expectedVersion: cart.version,
                      })
                    }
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
                    onClick={() =>
                      updateMut.mutate({
                        itemId: item.id,
                        quantity: item.quantity + 1,
                        expectedVersion: cart.version,
                      })
                    }
                  >
                    <Plus className="size-3.5" />
                  </Button>
                </div>
                <span className="w-24 text-right text-sm font-semibold text-primary-text tabular-nums">
                  {formatVnd(item.lineSubtotal)}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  aria-label="Xóa sản phẩm"
                  disabled={removeMut.isPending}
                  onClick={() =>
                    removeMut.mutate({ itemId: item.id, expectedVersion: cart.version })
                  }
                >
                  <Trash2 className="size-4 text-muted-foreground hover:text-destructive-text" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}

        {singleInstallableItem && affiliatedServices.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Wrench className="size-4 text-primary-text" aria-hidden="true" />
                Dịch vụ lắp đặt kèm theo (tùy chọn)
              </CardTitle>
              <CardDescription>
                Đơn có dịch vụ lắp đặt sẽ thanh toán trực tuyến qua VNPay.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              {affiliatedServices.map((svc) => {
                const selected = cart.installationOfferingId === svc.id;
                return (
                  <div
                    key={svc.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{svc.name}</p>
                      <p className="text-xs text-muted-foreground">{formatVnd(svc.basePrice)}</p>
                    </div>
                    {selected ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={clearInstallMut.isPending}
                        onClick={() => clearInstallMut.mutate(cart.version)}
                      >
                        Bỏ chọn
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={setInstallMut.isPending}
                        onClick={() =>
                          setInstallMut.mutate({
                            offeringId: svc.id,
                            productId: singleInstallableItem.productId,
                            expectedVersion: cart.version,
                          })
                        }
                      >
                        Chọn lắp đặt
                      </Button>
                    )}
                  </div>
                );
              })}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="text-base">Tóm tắt đơn hàng</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3 text-sm">
          <div className="flex justify-between text-muted-foreground">
            <span>Số lượng</span>
            <span>{cart.totalQuantity} sản phẩm</span>
          </div>
          {cart.installationOfferingId ? (
            <div className="flex justify-between text-muted-foreground">
              <span>Dịch vụ lắp đặt</span>
              <span className="font-medium text-foreground">Đã chọn (tính khi thanh toán)</span>
            </div>
          ) : null}
          <Separator />
          <div className="flex justify-between text-base font-bold">
            <span>Tạm tính</span>
            <span className="text-primary-text tabular-nums">{formatVnd(cart.subtotal)}</span>
          </div>
        </CardContent>
        <CardFooter>
          <Button asChild className="w-full" disabled={cart.validationIssues.length > 0}>
            <Link href="/checkout">Tiến hành thanh toán</Link>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

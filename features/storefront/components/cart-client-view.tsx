"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Minus, Plus, Trash2, ShoppingBag, RefreshCw, AlertCircle, Wrench } from "lucide-react";
import { toast } from "sonner";
import { GatewayApiError } from "@/shared/api/api-envelope";
import {
  customerClientApi,
  type CartDto,
} from "@/features/storefront/api/storefront.client";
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

const QUANTITY_DEBOUNCE_MS = 300;

function applyOptimisticQuantity(
  cart: CartDto,
  itemId: string,
  nextQty: number
): CartDto {
  const nextItems =
    nextQty <= 0
      ? cart.items.filter((i) => i.id !== itemId)
      : cart.items.map((i) =>
          i.id === itemId
            ? { ...i, quantity: nextQty, lineSubtotal: i.unitPrice * nextQty }
            : i
        );
  const totalQuantity = nextItems.reduce((acc, i) => acc + i.quantity, 0);
  const subtotal = nextItems.reduce((acc, i) => acc + i.lineSubtotal, 0);
  return {
    ...cart,
    items: nextItems,
    totalQuantity,
    subtotal,
  };
}

export function CartClientView() {
  const queryClient = useQueryClient();
  const { data: cart, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: ["customer-cart"],
    queryFn: () => customerClientApi.getCart(),
    refetchOnWindowFocus: true,
    staleTime: 15_000,
  });

  // Track debounced quantity updates per item & serialize server writes so cart.version never races
  const debounceTimersRef = React.useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const pendingQtyTargetsRef = React.useRef<Map<string, number>>(new Map());
  const writeQueueRef = React.useRef<Promise<void>>(Promise.resolve());
  const mutationSeqRef = React.useRef(0);
  const [pendingDebounces, setPendingDebounces] = React.useState(0);
  const [inFlightCount, setInFlightCount] = React.useState(0);

  React.useEffect(() => {
    const timers = debounceTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const { singleInstallableItem, totalInstallableQty } = React.useMemo(() => {
    if (!cart) return { singleInstallableItem: null, totalInstallableQty: 0 };
    const installables = cart.items.filter((i) => i.installable);
    const qty = installables.reduce((acc, i) => acc + i.quantity, 0);
    return {
      singleInstallableItem: qty === 1 ? installables[0] : null,
      totalInstallableQty: qty,
    };
  }, [cart]);

  const targetInstallCategory = singleInstallableItem?.defaultInstallCategory?.trim() || null;

  const { data: affiliatedServices = [] } = useQuery({
    queryKey: ["affiliated-services", cart?.merchantId, targetInstallCategory],
    queryFn: () =>
      customerClientApi.listAffiliatedServices(cart!.merchantId!, targetInstallCategory),
    enabled: Boolean(cart?.merchantId && singleInstallableItem && targetInstallCategory),
  });

  const handleConflict = React.useCallback(
    (err: unknown) => {
      if (
        err instanceof GatewayApiError &&
        (err.errorCode === "CART_VERSION_CONFLICT" || err.status === 409)
      ) {
        toast.error(
          "Giỏ hàng vừa được cập nhật ở thiết bị khác. Đang tải lại dữ liệu mới nhất."
        );
        void queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
        return true;
      }
      return false;
    },
    [queryClient]
  );

  const enqueueQuantitySync = React.useCallback(
    (itemId: string, targetQty: number, seq: number) => {
      writeQueueRef.current = writeQueueRef.current.then(async () => {
        setInFlightCount((c) => c + 1);
        try {
          const latestCart = queryClient.getQueryData<CartDto>(["customer-cart"]);
          const expectedVersion = latestCart?.version;
          const next =
            targetQty <= 0
              ? await customerClientApi.removeCartItem(itemId, expectedVersion)
              : await customerClientApi.updateCartItem(itemId, {
                  quantity: targetQty,
                  expectedVersion,
                });
          // Only apply server snapshot if no newer local edit superseded this request
          if (seq === mutationSeqRef.current) {
            queryClient.setQueryData(["customer-cart"], next);
          } else {
            // Update authoritative version without clobbering newer optimistic quantities
            queryClient.setQueryData<CartDto>(["customer-cart"], (current) =>
              current ? { ...current, version: next.version } : next
            );
          }
        } catch (err) {
          if (!handleConflict(err)) {
            toast.error(
              err instanceof Error ? err.message : "Không thể cập nhật số lượng"
            );
            void queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
          }
        } finally {
          setInFlightCount((c) => Math.max(0, c - 1));
        }
      });
    },
    [handleConflict, queryClient]
  );

  const handleQuantityStep = (itemId: string, nextQty: number) => {
    const current = queryClient.getQueryData<CartDto>(["customer-cart"]);
    if (!current) return;

    const seq = ++mutationSeqRef.current;
    queryClient.setQueryData<CartDto>(
      ["customer-cart"],
      applyOptimisticQuantity(current, itemId, nextQty)
    );

    const existingTimer = debounceTimersRef.current.get(itemId);
    if (existingTimer) {
      clearTimeout(existingTimer);
    } else {
      setPendingDebounces((c) => c + 1);
    }
    pendingQtyTargetsRef.current.set(itemId, nextQty);

    const timer = setTimeout(() => {
      debounceTimersRef.current.delete(itemId);
      setPendingDebounces((c) => Math.max(0, c - 1));
      const finalQty = pendingQtyTargetsRef.current.get(itemId);
      pendingQtyTargetsRef.current.delete(itemId);
      if (finalQty !== undefined) {
        enqueueQuantitySync(itemId, finalQty, seq);
      }
    }, QUANTITY_DEBOUNCE_MS);
    debounceTimersRef.current.set(itemId, timer);
  };

  const removeMut = useMutation({
    mutationKey: ["customer-cart-mutation"],
    onMutate: async ({ itemId }: { itemId: string; expectedVersion: number }) => {
      const existingTimer = debounceTimersRef.current.get(itemId);
      if (existingTimer) {
        clearTimeout(existingTimer);
        debounceTimersRef.current.delete(itemId);
        pendingQtyTargetsRef.current.delete(itemId);
        setPendingDebounces((c) => Math.max(0, c - 1));
      }
      await queryClient.cancelQueries({ queryKey: ["customer-cart"] });
      const previousCart = queryClient.getQueryData<CartDto>(["customer-cart"]);
      const seq = ++mutationSeqRef.current;
      if (previousCart) {
        queryClient.setQueryData<CartDto>(
          ["customer-cart"],
          applyOptimisticQuantity(previousCart, itemId, 0)
        );
      }
      return { previousCart, seq };
    },
    mutationFn: ({
      itemId,
      expectedVersion,
    }: {
      itemId: string;
      expectedVersion: number;
    }) => customerClientApi.removeCartItem(itemId, expectedVersion),
    onSuccess: (next, _vars, ctx) => {
      if (!ctx || ctx.seq === mutationSeqRef.current) {
        queryClient.setQueryData(["customer-cart"], next);
      }
      toast.success("Đã xóa sản phẩm khỏi giỏ");
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previousCart) {
        queryClient.setQueryData(["customer-cart"], ctx.previousCart);
      }
      if (!handleConflict(err)) {
        toast.error(err instanceof Error ? err.message : "Không thể xóa sản phẩm");
      }
    },
  });

  const clearMut = useMutation({
    mutationKey: ["customer-cart-mutation"],
    onMutate: async () => {
      for (const timer of debounceTimersRef.current.values()) {
        clearTimeout(timer);
      }
      debounceTimersRef.current.clear();
      pendingQtyTargetsRef.current.clear();
      setPendingDebounces(0);
      await queryClient.cancelQueries({ queryKey: ["customer-cart"] });
      const previousCart = queryClient.getQueryData<CartDto>(["customer-cart"]);
      const seq = ++mutationSeqRef.current;
      if (previousCart) {
        queryClient.setQueryData<CartDto>(["customer-cart"], {
          ...previousCart,
          items: [],
          totalQuantity: 0,
          subtotal: 0,
          installationOfferingId: null,
        });
      }
      return { previousCart, seq };
    },
    mutationFn: (expectedVersion: number) =>
      customerClientApi.clearCart(expectedVersion),
    onSuccess: (next, _vars, ctx) => {
      if (!ctx || ctx.seq === mutationSeqRef.current) {
        queryClient.setQueryData(["customer-cart"], next);
      }
      toast.success("Đã làm trống giỏ hàng");
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.previousCart) {
        queryClient.setQueryData(["customer-cart"], ctx.previousCart);
      }
      if (!handleConflict(err)) {
        toast.error(err instanceof Error ? err.message : "Không thể xóa giỏ hàng");
      }
    },
  });

  const setInstallMut = useMutation({
    mutationKey: ["customer-cart-mutation"],
    mutationFn: ({
      offeringId,
      productId,
      expectedVersion,
    }: {
      offeringId: string;
      productId: string;
      expectedVersion: number;
    }) =>
      customerClientApi.setCartInstallation({
        offeringId,
        productId,
        expectedVersion,
      }),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã chọn dịch vụ lắp đặt");
    },
    onError: (err) => {
      if (!handleConflict(err)) {
        toast.error(
          err instanceof Error ? err.message : "Không thể chọn dịch vụ lắp đặt"
        );
      }
    },
  });

  const clearInstallMut = useMutation({
    mutationKey: ["customer-cart-mutation"],
    mutationFn: (expectedVersion: number) =>
      customerClientApi.clearCartInstallation(expectedVersion),
    onSuccess: (next) => {
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã bỏ dịch vụ lắp đặt");
    },
    onError: (err) => {
      if (!handleConflict(err)) {
        toast.error(
          err instanceof Error ? err.message : "Không thể bỏ dịch vụ lắp đặt"
        );
      }
    },
  });

  const hasPendingMutations =
    pendingDebounces > 0 ||
    inFlightCount > 0 ||
    removeMut.isPending ||
    clearMut.isPending ||
    setInstallMut.isPending ||
    clearInstallMut.isPending;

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

  const checkoutBlocked = cart.validationIssues.length > 0 || hasPendingMutations;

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
                    onClick={() => handleQuantityStep(item.id, item.quantity - 1)}
                  >
                    <Minus className="size-3.5" />
                  </Button>
                  <span className="w-8 text-center text-sm font-medium tabular-nums">
                    {item.quantity}
                  </span>
                  <Button
                    type="button"
                    size="icon"
                    variant="ghost"
                    className="size-8"
                    aria-label="Tăng số lượng"
                    disabled={item.quantity >= item.availableQty}
                    onClick={() => handleQuantityStep(item.id, item.quantity + 1)}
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

        {totalInstallableQty >= 2 ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <Wrench className="size-4 text-primary-text" aria-hidden="true" />
                Dịch vụ lắp đặt kèm theo
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Alert>
                <AlertCircle className="size-4" aria-hidden="true" />
                <AlertDescription>
                  Dịch vụ lắp đặt kèm theo hiện chỉ hỗ trợ tối đa 1 thiết bị/đơn hàng. Vui lòng tách
                  riêng từng thiết bị nếu bạn cần đặt kèm lắp đặt.
                </AlertDescription>
              </Alert>
            </CardContent>
          </Card>
        ) : singleInstallableItem && affiliatedServices.length > 0 ? (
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
            <span className="tabular-nums">{cart.totalQuantity} sản phẩm</span>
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
        <CardFooter className="flex flex-col gap-2">
          {checkoutBlocked ? (
            <Button className="w-full" disabled>
              {hasPendingMutations ? "Đang đồng bộ giỏ hàng..." : "Tiến hành thanh toán"}
            </Button>
          ) : (
            <Button asChild className="w-full">
              <Link href="/checkout">Tiến hành thanh toán</Link>
            </Button>
          )}
        </CardFooter>
      </Card>
    </div>
  );
}

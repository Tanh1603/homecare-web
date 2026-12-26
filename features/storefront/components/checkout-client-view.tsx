"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, AlertCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";

export function CheckoutClientView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: cart, isLoading: cartLoading } = useQuery({
    queryKey: ["customer-cart"],
    queryFn: () => customerClientApi.getCart(),
  });
  const { data: addresses = [], isLoading: addrLoading } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  const hasInstallation = Boolean(cart?.installationOfferingId);
  const {
    data: affiliatedServices = [],
    isLoading: installLoading,
    isError: installError,
    refetch: refetchInstall,
  } = useQuery({
    queryKey: ["affiliated-services", cart?.merchantId],
    queryFn: () => customerClientApi.listAffiliatedServices(cart!.merchantId!),
    enabled: Boolean(hasInstallation && cart?.merchantId),
  });

  const selectedInstallService = React.useMemo(
    () => affiliatedServices.find((s) => s.id === cart?.installationOfferingId) ?? null,
    [affiliatedServices, cart?.installationOfferingId]
  );

  // Authoritative resolution: explicit 0 VND from backend is valid; missing offering or null price is unresolved.
  const installPricingResolved =
    !hasInstallation ||
    (!installLoading &&
      !installError &&
      selectedInstallService !== null &&
      typeof selectedInstallService.basePrice === "number" &&
      Number.isFinite(selectedInstallService.basePrice));

  const offeringConsentKey = selectedInstallService
    ? `${selectedInstallService.id}:${selectedInstallService.providerId}:${selectedInstallService.basePrice}`
    : null;

  const [selectedAddressId, setSelectedAddressId] = React.useState<string>("");
  const [paymentMethod, setPaymentMethod] = React.useState<"COD" | "VNPAY">("COD");
  const [consentedOfferingKey, setConsentedOfferingKey] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const idempotencyRef = React.useRef<{ fingerprint: string; key: string } | null>(null);

  const installConsentAccepted =
    offeringConsentKey !== null && consentedOfferingKey === offeringConsentKey;

  const clearInstallMut = useMutation({
    mutationFn: () => customerClientApi.clearCartInstallation(cart?.version),
    onSuccess: (next) => {
      setConsentedOfferingKey(null);
      queryClient.setQueryData(["customer-cart"], next);
      toast.success("Đã bỏ dịch vụ lắp đặt khỏi đơn hàng");
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể bỏ dịch vụ lắp đặt"),
  });

  const effectivePaymentMethod: "COD" | "VNPAY" = hasInstallation ? "VNPAY" : paymentMethod;
  const effectiveAddressId =
    selectedAddressId || (addresses.find((a) => a.isDefault) ?? addresses[0])?.id || "";
  const resolvedInstallFee =
    hasInstallation && installPricingResolved && selectedInstallService?.basePrice != null
      ? selectedInstallService.basePrice
      : null;
  const grandTotal =
    resolvedInstallFee !== null ? (cart?.subtotal ?? 0) + resolvedInstallFee : null;

  async function handleSubmit() {
    if (!cart || cart.items.length === 0) {
      toast.error("Giỏ hàng đang trống");
      return;
    }
    if (!effectiveAddressId) {
      toast.error("Vui lòng chọn địa chỉ giao hàng");
      return;
    }
    if (hasInstallation && !installPricingResolved) {
      toast.error("Chưa tải được giá dịch vụ lắp đặt. Vui lòng thử lại hoặc bỏ lắp đặt.");
      return;
    }
    if (hasInstallation && !installConsentAccepted) {
      toast.error("Vui lòng xác nhận đồng ý điều khoản dịch vụ lắp đặt");
      return;
    }

    // Keep the exact same Idempotency-Key across retries of the identical checkout payload
    const fingerprint = `${cart.cartId ?? ""}:${cart.version}:${effectiveAddressId}:${effectivePaymentMethod}:${cart.installationOfferingId ?? ""}`;
    if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== fingerprint) {
      idempotencyRef.current = {
        fingerprint,
        key: `web-ord-${crypto.randomUUID()}`,
      };
    }
    const idempotencyKey = idempotencyRef.current.key;

    setSubmitting(true);
    try {
      const order = await customerClientApi.createOrder({
        items: cart.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          targetDeviceId: i.targetDeviceId ?? null,
        })),
        shippingAddressId: effectiveAddressId,
        paymentMethod: effectivePaymentMethod,
        installOfferingId: cart.installationOfferingId,
        serviceAddressId: hasInstallation ? effectiveAddressId : null,
        installConsentAccepted: hasInstallation ? installConsentAccepted : undefined,
        idempotencyKey,
      });
      idempotencyRef.current = null;
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      await queryClient.invalidateQueries({ queryKey: ["customer-orders"] });

      if (effectivePaymentMethod === "VNPAY") {
        const returnUrl = `${window.location.origin}/orders/${encodeURIComponent(order.id)}?paymentReturn=1`;
        const attempt = await customerClientApi.createPaymentAttempt(
          order.id,
          `web-pay-${order.id}`,
          returnUrl
        );
        if (attempt.paymentUrl) {
          window.location.assign(attempt.paymentUrl);
          return;
        }
      }
      toast.success("Đặt hàng thành công!");
      router.push(`/orders/${order.id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Không thể tạo đơn hàng");
    } finally {
      setSubmitting(false);
    }
  }

  if (cartLoading || addrLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-32 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <Alert>
        <AlertCircle />
        <AlertDescription>
          Giỏ hàng của bạn đang trống. Vui lòng thêm sản phẩm trước khi thanh toán.
        </AlertDescription>
      </Alert>
    );
  }

  const checkoutDisabled =
    submitting ||
    !effectiveAddressId ||
    (hasInstallation && (!installPricingResolved || !installConsentAccepted));

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="flex flex-col gap-6 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {hasInstallation ? "Địa chỉ giao hàng & lắp đặt" : "Địa chỉ giao hàng"}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {addresses.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Chưa có địa chỉ nào. Vui lòng thêm địa chỉ trong trang Tài khoản.
              </p>
            ) : (
              <div className="flex flex-col gap-2">
                {addresses.map((addr) => (
                  <label
                    key={addr.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${
                      effectiveAddressId === addr.id ? "border-primary bg-accent/40" : "border-border"
                    }`}
                  >
                    <input
                      type="radio"
                      name="address"
                      checked={effectiveAddressId === addr.id}
                      onChange={() => setSelectedAddressId(addr.id)}
                      className="mt-1"
                    />
                    <div>
                      <p className="font-medium">
                        {addr.recipientName || addr.label || "Địa chỉ nhận hàng"}
                      </p>
                      <p className="text-xs text-muted-foreground">{addr.formattedAddress}</p>
                    </div>
                  </label>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {hasInstallation ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Dịch vụ lắp đặt kèm theo</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm">
              {installLoading ? (
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-5 w-48" />
                  <Skeleton className="h-4 w-32" />
                  <p className="text-xs text-muted-foreground">
                    Đang tải đơn giá dịch vụ lắp đặt từ hệ thống...
                  </p>
                </div>
              ) : !installPricingResolved ? (
                <Alert variant="destructive">
                  <AlertCircle />
                  <AlertDescription className="flex flex-col gap-3">
                    <span>
                      Không thể xác minh đơn giá hoặc thông tin dịch vụ lắp đặt. Không thể thanh toán khi chưa có giá chính xác.
                    </span>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => refetchInstall()}
                      >
                        <RefreshCw data-icon="inline-start" />
                        Thử lại
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={clearInstallMut.isPending}
                        onClick={() => clearInstallMut.mutate()}
                      >
                        Bỏ dịch vụ lắp đặt
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2 rounded-lg border border-border p-3">
                    <div>
                      <p className="font-medium">{selectedInstallService!.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Đơn vị thực hiện: {selectedInstallService!.providerName || selectedInstallService!.providerId}
                      </p>
                      <p className="mt-1 text-xs font-semibold text-primary">
                        Phí lắp đặt: {formatVnd(selectedInstallService!.basePrice)}
                      </p>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={clearInstallMut.isPending}
                      onClick={() => clearInstallMut.mutate()}
                    >
                      Bỏ lắp đặt
                    </Button>
                  </div>
                  <label className="flex cursor-pointer items-start gap-2.5 text-xs">
                    <input
                      type="checkbox"
                      checked={installConsentAccepted}
                      onChange={(e) =>
                        setConsentedOfferingKey(e.target.checked ? offeringConsentKey : null)
                      }
                      className="mt-0.5"
                    />
                    <span>
                      Tôi xác nhận đồng ý điều khoản lắp đặt và cho phép đơn vị kỹ thuật liên hệ điều phối sau khi giao hàng.
                    </span>
                  </label>
                </>
              )}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Phương thức thanh toán</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {hasInstallation ? (
              <Alert>
                <AlertCircle />
                <AlertDescription>
                  Đơn hàng có dịch vụ lắp đặt bắt buộc thanh toán trực tuyến qua VNPay.
                </AlertDescription>
              </Alert>
            ) : null}
            <div className="grid gap-2 sm:grid-cols-2">
              {(["COD", "VNPAY"] as const).map((m) => {
                const disabled = hasInstallation && m === "COD";
                return (
                  <label
                    key={m}
                    className={`flex items-center gap-2 rounded-lg border p-3 text-sm font-medium ${
                      disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer"
                    } ${
                      effectivePaymentMethod === m ? "border-primary bg-accent/40" : "border-border"
                    }`}
                  >
                    <input
                      type="radio"
                      name="paymentMethod"
                      disabled={disabled}
                      checked={effectivePaymentMethod === m}
                      onChange={() => setPaymentMethod(m)}
                    />
                    <span>
                      {m === "COD"
                        ? "Thanh toán khi nhận hàng (COD)"
                        : "Thanh toán trực tuyến VNPay"}
                    </span>
                  </label>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit">
        <CardHeader>
          <CardTitle className="text-base">Xác nhận đơn hàng</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ul className="flex flex-col gap-2 text-xs text-muted-foreground">
            {cart.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-2">
                <span className="truncate">
                  {item.name} × {item.quantity}
                </span>
                <span className="shrink-0 font-medium text-foreground">
                  {formatVnd(item.lineSubtotal)}
                </span>
              </li>
            ))}
          </ul>
          {hasInstallation ? (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Phí lắp đặt</span>
              <span className="font-medium text-foreground">
                {resolvedInstallFee !== null ? formatVnd(resolvedInstallFee) : "Chưa xác định"}
              </span>
            </div>
          ) : null}
          <Separator />
          <div className="flex justify-between text-base font-bold">
            <span>Tổng thanh toán</span>
            <span className="text-primary">
              {grandTotal !== null ? formatVnd(grandTotal) : "Đang cập nhật"}
            </span>
          </div>
        </CardContent>
        <CardFooter>
          <Button
            className="w-full"
            onClick={handleSubmit}
            disabled={checkoutDisabled}
          >
            {submitting ? (
              <LoaderCircle className="animate-spin" data-icon="inline-start" aria-hidden="true" />
            ) : null}
            <span>
              {effectivePaymentMethod === "COD" ? "Đặt hàng (COD)" : "Thanh toán qua VNPay"}
            </span>
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}

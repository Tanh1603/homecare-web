"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useIsMutating, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { AddressFormDialog } from "@/features/storefront/components/address-form-dialog";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { isQuoteService } from "@/features/storefront/lib/catalog-format";
import { cn, formatVnd } from "@/shared/lib/utils";
import { Alert, AlertDescription } from "@/shared/ui/alert";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { Checkbox } from "@/shared/ui/checkbox";
import { Label } from "@/shared/ui/label";
import { RadioGroup, RadioGroupItem } from "@/shared/ui/radio-group";
import { Separator } from "@/shared/ui/separator";
import { Skeleton } from "@/shared/ui/skeleton";
import { Spinner } from "@/shared/ui/spinner";

export function CheckoutClientView() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pendingCartMutations = useIsMutating({
    mutationKey: ["customer-cart-mutation"],
  });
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

  // Authoritative resolution: explicit 0 VND from backend is valid; missing offering,
  // QUOTE_REQUIRED, or null/negative basePrice is unresolved.
  const installPricingResolved =
    !hasInstallation ||
    (!installLoading &&
      !installError &&
      selectedInstallService !== null &&
      !isQuoteService(selectedInstallService) &&
      typeof selectedInstallService.basePrice === "number" &&
      Number.isFinite(selectedInstallService.basePrice) &&
      selectedInstallService.basePrice >= 0);

  const offeringConsentKey = selectedInstallService
    ? `${selectedInstallService.id}:${selectedInstallService.providerId}:${selectedInstallService.basePrice}`
    : null;

  const [selectedAddressId, setSelectedAddressId] = React.useState<string>("");
  const [addrDialogOpen, setAddrDialogOpen] = React.useState(false);
  const [paymentMethod, setPaymentMethod] = React.useState<"COD" | "VNPAY">("COD");
  const [consentedOfferingKey, setConsentedOfferingKey] = React.useState<string | null>(null);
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
  const resolvedInstallFee = !hasInstallation
    ? 0
    : installPricingResolved
      ? (selectedInstallService?.basePrice ?? null)
      : null;
  const grandTotal =
    resolvedInstallFee !== null ? (cart?.subtotal ?? 0) + resolvedInstallFee : null;

  const submitOrderMut = useMutation({
    mutationFn: async (idempotencyKey: string) => {
      if (!cart) {
        throw new Error("Giỏ hàng đang trống");
      }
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

      if (effectivePaymentMethod === "VNPAY") {
        const returnUrl = `${window.location.origin}/orders/${encodeURIComponent(order.id)}?paymentReturn=1`;
        const attempt = await customerClientApi.createPaymentAttempt(
          order.id,
          `web-pay-${order.id}`,
          returnUrl
        );
        return { order, paymentUrl: attempt.paymentUrl ?? null };
      }

      return { order, paymentUrl: null };
    },
    onSuccess: ({ order, paymentUrl }) => {
      idempotencyRef.current = null;
      if (paymentUrl) {
        // Prioritize immediate handoff to VNPay once the payment URL is confirmed.
        window.location.assign(paymentUrl);
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      void queryClient.invalidateQueries({ queryKey: ["customer-orders"] });
      toast.success("Đặt hàng thành công!");
      router.push(`/orders/${order.id}`);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Không thể tạo đơn hàng");
    },
  });

  function handleSubmit() {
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

    const fingerprint = `${cart.cartId ?? ""}:${cart.version}:${effectiveAddressId}:${effectivePaymentMethod}:${cart.installationOfferingId ?? ""}`;
    if (!idempotencyRef.current || idempotencyRef.current.fingerprint !== fingerprint) {
      idempotencyRef.current = {
        fingerprint,
        key: `web-ord-${crypto.randomUUID()}`,
      };
    }
    submitOrderMut.mutate(idempotencyRef.current.key);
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
    submitOrderMut.isPending ||
    pendingCartMutations > 0 ||
    !effectiveAddressId ||
    (hasInstallation && (!installPricingResolved || !installConsentAccepted));

  return (
    <div className="grid min-w-0 gap-6 lg:grid-cols-3">
      <div className="flex min-w-0 flex-col gap-6 lg:col-span-2">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">
              {hasInstallation ? "Địa chỉ giao hàng & lắp đặt" : "Địa chỉ giao hàng"}
            </CardTitle>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setAddrDialogOpen(true)}
              className="h-8 text-xs"
            >
              + Thêm địa chỉ
            </Button>
          </CardHeader>
          <CardContent>
            {addresses.length === 0 ? (
              <div className="flex flex-col items-start gap-2 text-sm text-muted-foreground">
                <p>Chưa có địa chỉ nào. Hãy thêm địa chỉ nhận hàng để tiếp tục.</p>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => setAddrDialogOpen(true)}
                >
                  Thêm địa chỉ ngay
                </Button>
              </div>
            ) : (
              <RadioGroup
                value={effectiveAddressId}
                onValueChange={setSelectedAddressId}
                className="flex flex-col gap-2"
              >
                {addresses.map((addr) => {
                  const radioId = `checkout-address-${addr.id}`;
                  return (
                    <Label
                      key={addr.id}
                      htmlFor={radioId}
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm font-normal",
                        effectiveAddressId === addr.id
                          ? "border-primary bg-accent/40"
                          : "border-border"
                      )}
                    >
                      <RadioGroupItem id={radioId} value={addr.id} className="mt-0.5" />
                      <div className="flex flex-col gap-0.5">
                        <span className="font-medium">
                          {addr.recipientName || addr.label || "Địa chỉ nhận hàng"}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {addr.formattedAddress}
                        </span>
                      </div>
                    </Label>
                  );
                })}
              </RadioGroup>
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
                      <p className="mt-1 text-xs font-semibold text-primary-text">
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
                  <div className="flex items-start gap-2.5">
                    <Checkbox
                      id="checkout-install-consent"
                      checked={installConsentAccepted}
                      onCheckedChange={(checked) =>
                        setConsentedOfferingKey(checked === true ? offeringConsentKey : null)
                      }
                      className="mt-0.5"
                    />
                    <Label
                      htmlFor="checkout-install-consent"
                      className="cursor-pointer text-xs font-normal leading-relaxed"
                    >
                      Tôi xác nhận đồng ý điều khoản lắp đặt và cho phép đơn vị kỹ thuật liên hệ điều phối sau khi giao hàng.
                    </Label>
                  </div>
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
            <RadioGroup
              value={effectivePaymentMethod}
              onValueChange={(val) => {
                if (val === "COD" || val === "VNPAY") {
                  setPaymentMethod(val);
                }
              }}
              className="grid gap-2 sm:grid-cols-2"
            >
              {(["COD", "VNPAY"] as const).map((m) => {
                const disabled = hasInstallation && m === "COD";
                const radioId = `checkout-payment-${m.toLowerCase()}`;
                return (
                  <Label
                    key={m}
                    htmlFor={radioId}
                    className={cn(
                      "flex items-center gap-2.5 rounded-lg border p-3 text-sm font-medium",
                      disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
                      effectivePaymentMethod === m
                        ? "border-primary bg-accent/40"
                        : "border-border"
                    )}
                  >
                    <RadioGroupItem id={radioId} value={m} disabled={disabled} />
                    <span>
                      {m === "COD"
                        ? "Thanh toán khi nhận hàng (COD)"
                        : "Thanh toán trực tuyến VNPay"}
                    </span>
                  </Label>
                );
              })}
            </RadioGroup>
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit min-w-0 overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">Xác nhận đơn hàng</CardTitle>
        </CardHeader>
        <CardContent className="flex min-w-0 flex-col gap-3">
          <ul className="flex min-w-0 flex-col gap-2 text-xs text-muted-foreground">
            {cart.items.map((item) => (
              <li key={item.id} className="flex min-w-0 items-baseline justify-between gap-2">
                <span className="min-w-0 flex-1 truncate">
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
            <span className="text-primary-text tabular-nums">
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
            {submitOrderMut.isPending ? <Spinner data-icon="inline-start" /> : null}
            <span>
              {effectivePaymentMethod === "COD" ? "Đặt hàng (COD)" : "Thanh toán qua VNPay"}
            </span>
          </Button>
        </CardFooter>
      </Card>

      <AddressFormDialog
        open={addrDialogOpen}
        onOpenChange={setAddrDialogOpen}
        onSaved={(saved) => setSelectedAddressId(saved.id)}
      />
    </div>
  );
}

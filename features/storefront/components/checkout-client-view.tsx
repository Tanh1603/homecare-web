"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
import { Button } from "@/shared/ui/button";
import { Alert, AlertDescription } from "@/shared/ui/alert";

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

  const [selectedAddressId, setSelectedAddressId] = React.useState<string>("");
  const [paymentMethod, setPaymentMethod] = React.useState<"COD" | "VNPAY">("COD");
  const [submitting, setSubmitting] = React.useState(false);

  const effectiveAddressId =
    selectedAddressId || (addresses.find((a) => a.isDefault) ?? addresses[0])?.id || "";

  async function handleSubmit() {
    if (!cart || cart.items.length === 0) {
      toast.error("Giỏ hàng đang trống");
      return;
    }
    if (!effectiveAddressId) {
      toast.error("Vui lòng chọn địa chỉ giao hàng");
      return;
    }
    setSubmitting(true);
    try {
      const idempotencyKey = `web-ord-${crypto.randomUUID()}`;
      const order = await customerClientApi.createOrder({
        items: cart.items.map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          targetDeviceId: i.targetDeviceId ?? null,
        })),
        shippingAddressId: effectiveAddressId,
        paymentMethod,
        installOfferingId: cart.installationOfferingId,
        idempotencyKey,
      });
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      await queryClient.invalidateQueries({ queryKey: ["customer-orders"] });

      if (paymentMethod === "VNPAY") {
        const attempt = await customerClientApi.createPaymentAttempt(order.id, `web-pay-${crypto.randomUUID()}`);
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
    return <p className="text-sm text-muted-foreground">Đang tải thông tin thanh toán…</p>;
  }

  if (!cart || cart.items.length === 0) {
    return (
      <Alert>
        <AlertCircle />
        <AlertDescription>Giỏ hàng của bạn đang trống. Vui lòng thêm sản phẩm trước khi thanh toán.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-base font-semibold">Địa chỉ giao hàng</h2>
          {addresses.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Chưa có địa chỉ nào. Vui lòng thêm địa chỉ trong trang Tài khoản.</p>
          ) : (
            <div className="mt-3 space-y-2">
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
                    <p className="font-medium">{addr.recipientName || addr.label || "Địa chỉ nhận hàng"}</p>
                    <p className="text-xs text-muted-foreground">{addr.formattedAddress}</p>
                  </div>
                </label>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-xl border border-border bg-surface p-5">
          <h2 className="text-base font-semibold">Phương thức thanh toán</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {(["COD", "VNPAY"] as const).map((m) => (
              <label
                key={m}
                className={`flex cursor-pointer items-center gap-2 rounded-lg border p-3 text-sm font-medium ${
                  paymentMethod === m ? "border-primary bg-accent/40" : "border-border"
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  checked={paymentMethod === m}
                  onChange={() => setPaymentMethod(m)}
                />
                <span>{m === "COD" ? "Thanh toán khi nhận hàng (COD)" : "Thanh toán trực tuyến VNPay"}</span>
              </label>
            ))}
          </div>
        </section>
      </div>

      <aside className="h-fit rounded-xl border border-border bg-surface p-6">
        <h2 className="text-base font-semibold">Xác nhận đơn hàng</h2>
        <ul className="mt-3 space-y-2 text-xs text-muted-foreground">
          {cart.items.map((item) => (
            <li key={item.id} className="flex justify-between gap-2">
              <span className="truncate">{item.name} × {item.quantity}</span>
              <span className="shrink-0 font-medium text-foreground">{formatVnd(item.lineSubtotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex justify-between border-t border-border-subtle pt-3 text-base font-bold">
          <span>Tổng cộng</span>
          <span className="text-primary">{formatVnd(cart.subtotal)}</span>
        </div>
        <Button className="mt-5 w-full gap-2" onClick={handleSubmit} disabled={submitting || !effectiveAddressId}>
          {submitting ? <LoaderCircle className="size-4 animate-spin" /> : null}
          <span>{paymentMethod === "COD" ? "Đặt hàng (COD)" : "Thanh toán qua VNPay"}</span>
        </Button>
      </aside>
    </div>
  );
}

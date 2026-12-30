"use client";

import * as React from "react";
import { Minus, Plus, Wrench } from "lucide-react";
import type { ServiceItem } from "@/features/storefront/api/storefront.server";
import { AddToCartButton } from "@/features/storefront/components/add-to-cart-button";
import { formatVnd } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";

export function ProductPurchaseActions({
  productId,
  productName,
  authenticated,
  returnPath,
  availableQty,
  installable = false,
  affiliatedServices = [],
}: {
  productId: string;
  productName: string;
  authenticated: boolean;
  returnPath: string;
  availableQty: number;
  installable?: boolean;
  affiliatedServices?: ServiceItem[];
}) {
  const maxQty = Math.max(1, availableQty);
  const [quantity, setQuantity] = React.useState(1);
  const [selectedInstallId, setSelectedInstallId] = React.useState<string>("");
  const outOfStock = availableQty <= 0;
  const effectiveInstallId = quantity === 1 && selectedInstallId ? selectedInstallId : null;

  return (
    <div className="mt-5 flex flex-col gap-3">
      {!outOfStock ? (
        <div className="flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-foreground">Số lượng</span>
          <div className="inline-flex items-center rounded-lg border border-border bg-background">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Giảm số lượng"
              disabled={quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="h-9 w-9 rounded-r-none"
            >
              <Minus className="size-3.5" aria-hidden="true" />
            </Button>
            <span
              aria-live="polite"
              className="w-10 text-center text-sm font-semibold tabular-nums"
            >
              {quantity}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Tăng số lượng"
              disabled={quantity >= maxQty}
              onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
              className="h-9 w-9 rounded-l-none"
            >
              <Plus className="size-3.5" aria-hidden="true" />
            </Button>
          </div>
        </div>
      ) : null}

      {installable && !outOfStock ? (
        <div className="rounded-lg border border-border bg-surface-secondary/50 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
            <Wrench className="size-3.5 text-primary-text" aria-hidden="true" />
            <span>Dịch vụ lắp đặt kèm theo (tùy chọn)</span>
          </div>
          {affiliatedServices.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Sản phẩm hỗ trợ lắp đặt, nhưng nhà bán hiện chưa liên kết gói lắp đặt khả dụng.
            </p>
          ) : quantity > 1 ? (
            <p className="text-xs text-muted-foreground">
              Đặt kèm dịch vụ lắp đặt chỉ áp dụng khi mua số lượng 1 sản phẩm.
            </p>
          ) : (
            <div className="space-y-1.5">
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-border bg-background px-2.5 py-2 text-xs">
                <input
                  type="radio"
                  name={`install-${productId}`}
                  checked={selectedInstallId === ""}
                  onChange={() => setSelectedInstallId("")}
                />
                <span className="font-medium text-foreground">Không kèm lắp đặt</span>
              </label>
              {affiliatedServices.map((svc) => (
                <label
                  key={svc.id}
                  className={`flex cursor-pointer items-start gap-2 rounded-md border px-2.5 py-2 text-xs transition-colors ${
                    selectedInstallId === svc.id
                      ? "border-primary bg-primary/5"
                      : "border-border bg-background hover:bg-surface-secondary"
                  }`}
                >
                  <input
                    type="radio"
                    name={`install-${productId}`}
                    checked={selectedInstallId === svc.id}
                    onChange={() => setSelectedInstallId(svc.id)}
                    className="mt-0.5"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-foreground">{svc.name}</span>
                    <span className="block text-[11px] text-muted-foreground">
                      {svc.providerName ? `${svc.providerName} · ` : ""}
                      {svc.basePrice != null ? formatVnd(svc.basePrice) : "Báo giá sau khảo sát"}
                    </span>
                  </span>
                </label>
              ))}
              {selectedInstallId ? (
                <p className="text-[11px] text-muted-foreground">
                  Đơn kèm lắp đặt cần thanh toán online qua VNPay khi đặt hàng.
                </p>
              ) : null}
            </div>
          )}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
        <AddToCartButton
          productId={productId}
          productName={productName}
          authenticated={authenticated}
          returnPath={returnPath}
          disabled={outOfStock}
          quantity={quantity}
          installationOfferingId={effectiveInstallId}
          variant="outline"
          mode="add"
          label="Thêm vào giỏ hàng"
          className="h-11 w-full gap-2"
        />
        <AddToCartButton
          productId={productId}
          productName={productName}
          authenticated={authenticated}
          returnPath={returnPath}
          disabled={outOfStock}
          quantity={quantity}
          installationOfferingId={effectiveInstallId}
          variant="default"
          mode="buy-now"
          label="Mua ngay"
          className="h-11 w-full gap-2"
        />
      </div>
    </div>
  );
}

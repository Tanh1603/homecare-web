"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { AddToCartButton } from "@/features/storefront/components/add-to-cart-button";
import { Button } from "@/shared/ui/button";

export function ProductPurchaseActions({
  productId,
  productName,
  authenticated,
  returnPath,
  availableQty,
}: {
  productId: string;
  productName: string;
  authenticated: boolean;
  returnPath: string;
  availableQty: number;
}) {
  const maxQty = Math.max(1, availableQty);
  const [quantity, setQuantity] = React.useState(1);
  const outOfStock = availableQty <= 0;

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

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1">
        <AddToCartButton
          productId={productId}
          productName={productName}
          authenticated={authenticated}
          returnPath={returnPath}
          disabled={outOfStock}
          quantity={quantity}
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
          variant="default"
          mode="buy-now"
          label="Mua ngay"
          className="h-11 w-full gap-2"
        />
      </div>
    </div>
  );
}

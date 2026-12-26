"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";

export function AddToCartButton({
  productId,
  authenticated,
  returnPath,
  disabled = false,
  quantity = 1,
  className,
}: {
  productId: string;
  authenticated: boolean;
  returnPath: string;
  disabled?: boolean;
  quantity?: number;
  className?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [pending, setPending] = React.useState(false);

  async function handleAdd() {
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    setPending(true);
    try {
      await customerClientApi.addCartItem({ productId, quantity });
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      toast.success("Đã thêm sản phẩm vào giỏ hàng");
    } catch (err) {
      if (err instanceof GatewayApiError && err.errorCode === "MIXED_MERCHANT_CART") {
        const confirmReplace = window.confirm(
          "Giỏ hàng đang có sản phẩm từ nhà cung cấp khác. Bạn có muốn xóa giỏ cũ và thêm sản phẩm này không?"
        );
        if (confirmReplace) {
          try {
            await customerClientApi.addCartItem({ productId, quantity, replaceMerchant: true });
            await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
            toast.success("Đã thay thế giỏ hàng và thêm sản phẩm mới");
          } catch (retryErr) {
            toast.error(retryErr instanceof Error ? retryErr.message : "Không thể cập nhật giỏ hàng");
          }
        }
        return;
      }
      if (err instanceof GatewayApiError && err.status === 401) {
        router.push(`/login?next=${encodeURIComponent(returnPath)}`);
        return;
      }
      toast.error(err instanceof Error ? err.message : "Không thể thêm vào giỏ hàng");
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      onClick={handleAdd}
      disabled={disabled || pending}
      className={className}
    >
      {pending ? (
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
      ) : (
        <ShoppingCart className="size-4" aria-hidden="true" />
      )}
      <span>{disabled ? "Hết hàng" : "Thêm vào giỏ"}</span>
    </Button>
  );
}

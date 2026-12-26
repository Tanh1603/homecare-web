"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ShoppingCart, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useQueryClient } from "@tanstack/react-query";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";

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
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [expectedVersion, setExpectedVersion] = React.useState<number | undefined>(undefined);

  async function handleAdd() {
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    setPending(true);
    try {
      const current = await customerClientApi.getCart().catch(() => null);
      const currentVersion = current?.version;
      setExpectedVersion(currentVersion);
      await customerClientApi.addCartItem({
        productId,
        quantity,
        expectedVersion: currentVersion,
      });
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      toast.success("Đã thêm sản phẩm vào giỏ hàng");
    } catch (err) {
      if (err instanceof GatewayApiError && err.errorCode === "MIXED_MERCHANT_CART") {
        setConfirmOpen(true);
        return;
      }
      if (err instanceof GatewayApiError && err.errorCode === "CART_VERSION_CONFLICT") {
        await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
        toast.error("Giỏ hàng vừa được cập nhật ở thiết bị khác. Vui lòng thử lại.");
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

  async function handleConfirmReplace() {
    setPending(true);
    try {
      await customerClientApi.addCartItem({
        productId,
        quantity,
        expectedVersion,
        replaceMerchant: true,
      });
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      toast.success("Đã thay thế giỏ hàng và thêm sản phẩm mới");
    } catch (retryErr) {
      if (retryErr instanceof GatewayApiError && retryErr.errorCode === "CART_VERSION_CONFLICT") {
        setConfirmOpen(false);
        await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
        toast.error("Giỏ hàng đã thay đổi ở thiết bị khác. Đã tải lại giỏ mới nhất.");
        return;
      }
      toast.error(retryErr instanceof Error ? retryErr.message : "Không thể cập nhật giỏ hàng");
    } finally {
      setPending(false);
    }
  }

  return (
    <>
      <Button
        type="button"
        onClick={handleAdd}
        disabled={disabled || pending}
        className={className}
      >
        {pending ? (
          <LoaderCircle className="animate-spin" data-icon="inline-start" aria-hidden="true" />
        ) : (
          <ShoppingCart data-icon="inline-start" aria-hidden="true" />
        )}
        <span>{disabled ? "Hết hàng" : "Thêm vào giỏ"}</span>
      </Button>

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Thay thế giỏ hàng hiện tại?</DialogTitle>
            <DialogDescription>
              Giỏ hàng đang có sản phẩm từ nhà cung cấp khác. Bạn có muốn xóa giỏ cũ và thêm sản phẩm này không?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => setConfirmOpen(false)}
            >
              Giữ giỏ cũ
            </Button>
            <Button
              type="button"
              disabled={pending}
              onClick={handleConfirmReplace}
            >
              {pending ? "Đang thay thế..." : "Thay thế giỏ hàng"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

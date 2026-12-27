"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ShoppingCart } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { GatewayApiError } from "@/shared/api/api-envelope";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Spinner } from "@/shared/ui/spinner";

export function AddToCartButton({
  productId,
  productName,
  authenticated,
  returnPath,
  disabled = false,
  quantity = 1,
  variant = "default",
  mode = "add",
  label,
  className,
}: {
  productId: string;
  productName?: string;
  authenticated: boolean;
  returnPath: string;
  disabled?: boolean;
  quantity?: number;
  variant?: "default" | "outline" | "secondary";
  mode?: "add" | "buy-now";
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [confirmOpen, setConfirmOpen] = React.useState(false);
  const [expectedVersion, setExpectedVersion] = React.useState<number | undefined>(undefined);

  const addMut = useMutation({
    mutationFn: async () => {
      const current = await customerClientApi.getCart().catch(() => null);
      const currentVersion = current?.version;
      setExpectedVersion(currentVersion);
      return customerClientApi.addCartItem({
        productId,
        quantity,
        expectedVersion: currentVersion,
      });
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      if (mode === "buy-now") {
        router.push("/cart");
        return;
      }
      toast.success(
        productName
          ? `Đã thêm ${quantity} × ${productName} vào giỏ hàng`
          : "Đã thêm sản phẩm vào giỏ hàng",
        {
          action: {
            label: "Xem giỏ hàng",
            onClick: () => router.push("/cart"),
          },
        }
      );
    },
    onError: async (err) => {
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
    },
  });

  const replaceMut = useMutation({
    mutationFn: () =>
      customerClientApi.addCartItem({
        productId,
        quantity,
        expectedVersion,
        replaceMerchant: true,
      }),
    onSuccess: async () => {
      setConfirmOpen(false);
      await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
      if (mode === "buy-now") {
        router.push("/cart");
        return;
      }
      toast.success("Đã thay thế giỏ hàng và thêm sản phẩm mới", {
        action: {
          label: "Xem giỏ hàng",
          onClick: () => router.push("/cart"),
        },
      });
    },
    onError: async (retryErr) => {
      if (retryErr instanceof GatewayApiError && retryErr.errorCode === "CART_VERSION_CONFLICT") {
        setConfirmOpen(false);
        await queryClient.invalidateQueries({ queryKey: ["customer-cart"] });
        toast.error("Giỏ hàng đã thay đổi ở thiết bị khác. Đã tải lại giỏ mới nhất.");
        return;
      }
      toast.error(retryErr instanceof Error ? retryErr.message : "Không thể cập nhật giỏ hàng");
    },
  });

  const pending = addMut.isPending || replaceMut.isPending;

  function handleAdd() {
    if (!authenticated) {
      router.push(`/login?next=${encodeURIComponent(returnPath)}`);
      return;
    }
    addMut.mutate();
  }

  return (
    <>
      <Button
        type="button"
        variant={variant}
        onClick={handleAdd}
        disabled={disabled || pending}
        className={className}
      >
        {pending ? (
          <Spinner data-icon="inline-start" />
        ) : mode === "add" ? (
          <ShoppingCart data-icon="inline-start" aria-hidden="true" />
        ) : null}
        <span>
          {disabled
            ? "Hết hàng"
            : label ?? (mode === "buy-now" ? "Mua ngay" : "Thêm vào giỏ")}
        </span>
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
              onClick={() => replaceMut.mutate()}
            >
              {replaceMut.isPending ? "Đang thay thế..." : "Thay thế giỏ hàng"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Pencil, Plus, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  customerClientApi,
  type AddressSummary,
} from "@/features/storefront/api/storefront.client";
import { AddressFormDialog } from "@/features/storefront/components/address-form-dialog";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { Skeleton } from "@/shared/ui/skeleton";

export function AddressesSection() {
  const queryClient = useQueryClient();
  const [addrDialogOpen, setAddrDialogOpen] = React.useState(false);
  const [editingAddr, setEditingAddr] = React.useState<AddressSummary | null>(null);
  const [deletingAddr, setDeletingAddr] = React.useState<AddressSummary | null>(null);

  const { data: addresses = [], isLoading: addrLoading } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  const setDefaultMut = useMutation({
    mutationFn: (id: string) => customerClientApi.setDefaultAddress(id),
    onSuccess: () => {
      toast.success("Đã đặt làm địa chỉ mặc định");
      void queryClient.invalidateQueries({ queryKey: ["customer-addresses"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể đặt địa chỉ mặc định"),
  });

  const deleteAddrMut = useMutation({
    mutationFn: (id: string) => customerClientApi.deleteAddress(id),
    onSuccess: () => {
      setDeletingAddr(null);
      toast.success("Đã xóa địa chỉ");
      void queryClient.invalidateQueries({ queryKey: ["customer-addresses"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể xóa địa chỉ"),
  });

  return (
    <>
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="size-4 text-primary-text" aria-hidden="true" />
            Sổ địa chỉ ({addresses.length})
          </CardTitle>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingAddr(null);
              setAddrDialogOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Thêm địa chỉ
          </Button>
        </CardHeader>
        <CardContent>
          {addrLoading ? (
            <Skeleton className="h-20 w-full rounded-lg" />
          ) : addresses.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="Chưa có địa chỉ"
              description="Thêm địa chỉ để đặt dịch vụ tại nhà và giao hàng linh kiện nhanh hơn."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingAddr(null);
                    setAddrDialogOpen(true);
                  }}
                >
                  Thêm địa chỉ đầu tiên
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {addresses.map((a) => {
                const isDef = Boolean(a.defaultShipping ?? a.isDefault);
                return (
                  <li
                    key={a.id}
                    className="flex flex-col gap-3 rounded-lg border border-border p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground">
                          {a.label || "Địa chỉ"}
                        </span>
                        {a.recipientName ? (
                          <span className="text-xs text-muted-foreground">
                            · {a.recipientName}
                          </span>
                        ) : null}
                        {a.phoneNumber ? (
                          <span className="text-xs text-muted-foreground">
                            · {a.phoneNumber}
                          </span>
                        ) : null}
                        {isDef ? <Badge variant="secondary">Mặc định</Badge> : null}
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {a.formattedAddress ||
                          [a.addressLine, a.wardName, a.provinceName]
                            .filter(Boolean)
                            .join(", ") ||
                          a.id}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      {!isDef ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={setDefaultMut.isPending}
                          onClick={() => setDefaultMut.mutate(a.id)}
                          className="h-8 gap-1 text-xs"
                        >
                          <Star className="size-3.5" aria-hidden="true" />
                          Đặt mặc định
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingAddr(a);
                          setAddrDialogOpen(true);
                        }}
                        className="h-8 gap-1 text-xs"
                      >
                        <Pencil className="size-3.5" aria-hidden="true" />
                        Sửa
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeletingAddr(a)}
                        aria-label={`Xóa địa chỉ ${a.label || ""}`}
                        className="h-8 text-xs text-destructive-text hover:text-destructive-text"
                      >
                        <Trash2 className="size-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>

      <AddressFormDialog
        open={addrDialogOpen}
        onOpenChange={setAddrDialogOpen}
        editing={editingAddr}
      />

      <Dialog open={Boolean(deletingAddr)} onOpenChange={(o) => !o && setDeletingAddr(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa địa chỉ này?</DialogTitle>
            <DialogDescription>
              Bạn có chắc muốn xóa địa chỉ{" "}
              <span className="font-medium text-foreground">
                {deletingAddr?.label || deletingAddr?.formattedAddress}
              </span>
              ? Các lịch hẹn và đơn hàng đã tạo trước đó vẫn được giữ nguyên.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleteAddrMut.isPending}
              onClick={() => setDeletingAddr(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteAddrMut.isPending}
              onClick={() => deletingAddr && deleteAddrMut.mutate(deletingAddr.id)}
            >
              {deleteAddrMut.isPending ? "Đang xóa..." : "Xóa địa chỉ"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

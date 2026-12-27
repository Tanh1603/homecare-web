"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Home,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Star,
  Trash2,
  User,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { formatRoleLabel } from "@/shared/auth/roles";
import { createSupabaseBrowserClient } from "@/shared/lib/supabase/client";
import {
  customerClientApi,
  type AddressSummary,
  type HouseholdSummary,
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
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

const householdSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên hộ gia đình")
    .max(120, "Tên hộ gia đình tối đa 120 ký tự"),
  address: z.string().trim().max(255, "Địa chỉ tối đa 255 ký tự").optional(),
  defaultServiceAddressId: z.string().optional(),
});

type HouseholdFormValues = z.infer<typeof householdSchema>;

export function CustomerAccountView({
  email,
  roles,
}: {
  email: string;
  roles: string[];
}) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [addrDialogOpen, setAddrDialogOpen] = React.useState(false);
  const [editingAddr, setEditingAddr] = React.useState<AddressSummary | null>(null);
  const [deletingAddr, setDeletingAddr] = React.useState<AddressSummary | null>(null);

  const [hhDialogOpen, setHhDialogOpen] = React.useState(false);
  const [editingHh, setEditingHh] = React.useState<HouseholdSummary | null>(null);
  const [deletingHh, setDeletingHh] = React.useState<HouseholdSummary | null>(null);

  const hhForm = useForm<HouseholdFormValues>({
    resolver: zodResolver(householdSchema),
    defaultValues: {
      name: "",
      address: "",
      defaultServiceAddressId: "",
    },
  });

  React.useEffect(() => {
    if (!hhDialogOpen) return;
    if (editingHh) {
      hhForm.reset({
        name: editingHh.name || "",
        address: editingHh.address || "",
        defaultServiceAddressId: editingHh.defaultServiceAddressId || "",
      });
    } else {
      hhForm.reset({
        name: "",
        address: "",
        defaultServiceAddressId: "",
      });
    }
  }, [hhDialogOpen, editingHh, hhForm]);

  async function handleSignOut() {
    try {
      const supabase = createSupabaseBrowserClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore if session is already cleared
    }
    queryClient.clear();
    router.push("/login");
    router.refresh();
  }

  const { data: households = [], isLoading: hhLoading } = useQuery({
    queryKey: ["customer-households"],
    queryFn: () => customerClientApi.listHouseholds(),
  });

  const { data: addresses = [], isLoading: addrLoading } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  const addressById = React.useMemo(
    () => new Map(addresses.map((a) => [a.id, a])),
    [addresses]
  );

  const saveHhMut = useMutation({
    mutationFn: (values: HouseholdFormValues) => {
      const payload = {
        name: values.name,
        address: values.address || undefined,
        timezone: "Asia/Ho_Chi_Minh",
        defaultServiceAddressId: values.defaultServiceAddressId || null,
      };
      if (editingHh) {
        return customerClientApi.updateHousehold(editingHh.id, payload);
      }
      return customerClientApi.createHousehold(payload);
    },
    onSuccess: () => {
      toast.success(editingHh ? "Đã cập nhật hộ gia đình" : "Đã thêm hộ gia đình");
      setHhDialogOpen(false);
      setEditingHh(null);
      void queryClient.invalidateQueries({ queryKey: ["customer-households"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể lưu hộ gia đình"),
  });

  const deleteHhMut = useMutation({
    mutationFn: (id: string) => customerClientApi.deleteHousehold(id),
    onSuccess: () => {
      setDeletingHh(null);
      toast.success("Đã xóa hộ gia đình");
      void queryClient.invalidateQueries({ queryKey: ["customer-households"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể xóa hộ gia đình"),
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

  const hhErrors = hhForm.formState.errors;

  return (
    <div className="flex flex-col gap-6">
      {/* Profile summary */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-full bg-accent text-accent-foreground">
              <User className="size-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{email || "Khách hàng HomeCare"}</p>
              <div className="flex flex-wrap gap-1.5">
                {roles.length > 0 ? (
                  roles.map((r) => (
                    <Badge key={r} variant="secondary">
                      {formatRoleLabel(r)}
                    </Badge>
                  ))
                ) : (
                  <Badge variant="secondary">{formatRoleLabel("CUSTOMER")}</Badge>
                )}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button asChild size="sm" variant="outline">
              <Link href="/bookings">Lịch hẹn</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/orders">Đơn hàng</Link>
            </Button>
            <Button asChild size="sm" variant="outline">
              <Link href="/appliances">Thiết bị</Link>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleSignOut}
              className="gap-1.5 text-destructive-text hover:text-destructive-text"
            >
              <LogOut className="size-3.5" aria-hidden="true" />
              Đăng xuất
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Households Full CRUD */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Home className="size-4 text-primary-text" aria-hidden="true" />
            Hộ gia đình ({households.length})
          </CardTitle>
          <Button
            type="button"
            size="sm"
            onClick={() => {
              setEditingHh(null);
              setHhDialogOpen(true);
            }}
            className="gap-1.5"
          >
            <Plus className="size-3.5" aria-hidden="true" />
            Thêm hộ gia đình
          </Button>
        </CardHeader>
        <CardContent>
          {hhLoading ? (
            <Skeleton className="h-20 w-full rounded-lg" />
          ) : households.length === 0 ? (
            <EmptyState
              icon={Home}
              title="Chưa có hộ gia đình"
              description="Tạo hộ gia đình để nhóm thiết bị và gắn địa chỉ thi công mặc định."
              action={
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    setEditingHh(null);
                    setHhDialogOpen(true);
                  }}
                >
                  Tạo hộ gia đình đầu tiên
                </Button>
              }
            />
          ) : (
            <ul className="flex flex-col gap-3">
              {households.map((hh) => {
                const linkedAddr = hh.defaultServiceAddressId
                  ? addressById.get(hh.defaultServiceAddressId)
                  : null;
                return (
                  <li
                    key={hh.id}
                    className="flex flex-col gap-3 rounded-lg border border-border p-3.5 text-sm sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground">{hh.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {linkedAddr?.formattedAddress ||
                          hh.address ||
                          "Chưa gắn địa chỉ mặc định"}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditingHh(hh);
                          setHhDialogOpen(true);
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
                        onClick={() => setDeletingHh(hh)}
                        aria-label={`Xóa hộ gia đình ${hh.name}`}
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

      {/* Address Book Full CRUD */}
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

      {/* Household Create/Edit Dialog */}
      <Dialog open={hhDialogOpen} onOpenChange={setHhDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={hhForm.handleSubmit((v) => saveHhMut.mutate(v))} noValidate>
            <DialogHeader>
              <DialogTitle>
                {editingHh ? "Chỉnh sửa hộ gia đình" : "Thêm hộ gia đình mới"}
              </DialogTitle>
              <DialogDescription>
                Quản lý không gian sống (nhà riêng, căn hộ, văn phòng) và liên kết địa chỉ dịch vụ.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 space-y-3.5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hh-name">Tên hộ gia đình</Label>
                <Input
                  id="hh-name"
                  placeholder="VD: Nhà Quận 7, Căn hộ Vinhomes..."
                  aria-invalid={Boolean(hhErrors.name)}
                  {...hhForm.register("name")}
                />
                {hhErrors.name ? (
                  <p className="text-xs text-destructive-text">{hhErrors.name.message}</p>
                ) : null}
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hh-addr-id">Địa chỉ mặc định từ sổ địa chỉ (tùy chọn)</Label>
                <NativeSelect id="hh-addr-id" {...hhForm.register("defaultServiceAddressId")}>
                  <NativeSelectOption value="">Không liên kết</NativeSelectOption>
                  {addresses.map((a) => (
                    <NativeSelectOption key={a.id} value={a.id}>
                      {a.label ? `${a.label} — ` : ""}
                      {a.formattedAddress || a.addressLine || a.id}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="hh-address">Ghi chú địa chỉ (tùy chọn)</Label>
                <Input
                  id="hh-address"
                  placeholder="VD: Tầng 12, tháp B..."
                  {...hhForm.register("address")}
                />
              </div>
            </div>
            <DialogFooter className="mt-5 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={saveHhMut.isPending}
                onClick={() => setHhDialogOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={saveHhMut.isPending}>
                {saveHhMut.isPending ? "Đang lưu..." : editingHh ? "Cập nhật" : "Lưu"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Household Dialog */}
      <Dialog open={Boolean(deletingHh)} onOpenChange={(o) => !o && setDeletingHh(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa hộ gia đình này?</DialogTitle>
            <DialogDescription>
              Bạn có chắc muốn xóa hộ gia đình{" "}
              <span className="font-medium text-foreground">{deletingHh?.name}</span>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleteHhMut.isPending}
              onClick={() => setDeletingHh(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteHhMut.isPending}
              onClick={() => deletingHh && deleteHhMut.mutate(deletingHh.id)}
            >
              {deleteHhMut.isPending ? "Đang xóa..." : "Xóa hộ gia đình"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Address Create/Edit Dialog */}
      <AddressFormDialog
        open={addrDialogOpen}
        onOpenChange={setAddrDialogOpen}
        editing={editingAddr}
      />

      {/* Delete Address Dialog */}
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
    </div>
  );
}

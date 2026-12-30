"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  customerClientApi,
  type AddressSummary,
} from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";

const addressSchema = z.object({
  label: z.string().trim().min(1, "Vui lòng nhập nhãn địa chỉ (VD: Nhà riêng)").max(60),
  recipientName: z.string().trim().min(1, "Vui lòng nhập tên người nhận").max(100),
  phoneNumber: z
    .string()
    .trim()
    .min(8, "Số điện thoại tối thiểu 8 chữ số")
    .max(20, "Số điện thoại không hợp lệ"),
  provinceCode: z.string().min(1, "Vui lòng chọn Tỉnh / Thành phố"),
  wardCode: z.string().min(1, "Vui lòng chọn Phường / Xã"),
  addressLine: z.string().trim().min(2, "Vui lòng nhập số nhà, tên đường").max(255),
  defaultShipping: z.boolean().optional(),
});

type AddressFormValues = z.infer<typeof addressSchema>;

export function AddressFormDialog({
  open,
  onOpenChange,
  editing,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editing?: AddressSummary | null;
  onSaved?: (address: AddressSummary) => void;
}) {
  const queryClient = useQueryClient();

  const form = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: "Nhà riêng",
      recipientName: "",
      phoneNumber: "",
      provinceCode: "",
      wardCode: "",
      addressLine: "",
      defaultShipping: true,
    },
  });

  const selectedProvince = useWatch({
    control: form.control,
    name: "provinceCode",
  });

  React.useEffect(() => {
    if (!open) return;
    if (editing) {
      form.reset({
        label: editing.label || "Nhà riêng",
        recipientName: editing.recipientName || "",
        phoneNumber: editing.phoneNumber || "",
        provinceCode: editing.provinceCode || "",
        wardCode: editing.wardCode || "",
        addressLine: editing.addressLine || "",
        defaultShipping: Boolean(editing.defaultShipping ?? editing.isDefault),
      });
    } else {
      form.reset({
        label: "Nhà riêng",
        recipientName: "",
        phoneNumber: "",
        provinceCode: "",
        wardCode: "",
        addressLine: "",
        defaultShipping: true,
      });
    }
  }, [open, editing, form]);

  const { data: provinces = [] } = useQuery({
    queryKey: ["locations-provinces"],
    queryFn: () => customerClientApi.listProvinces(),
    enabled: open,
    staleTime: 10 * 60_000,
  });

  const { data: wards = [], isFetching: wardsLoading } = useQuery({
    queryKey: ["locations-wards", selectedProvince],
    queryFn: () => customerClientApi.listWards(selectedProvince),
    enabled: open && Boolean(selectedProvince),
    staleTime: 10 * 60_000,
  });

  const saveMut = useMutation({
    mutationFn: async (values: AddressFormValues) => {
      if (editing) {
        return customerClientApi.updateAddress(editing.id, {
          label: values.label,
          recipientName: values.recipientName,
          phoneNumber: values.phoneNumber,
          addressLine: values.addressLine,
          locationCode: values.wardCode,
        });
      }
      return customerClientApi.createAddress({
        label: values.label,
        recipientName: values.recipientName,
        phoneNumber: values.phoneNumber,
        addressLine: values.addressLine,
        locationCode: values.wardCode,
        defaultShipping: values.defaultShipping,
      });
    },
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: ["customer-addresses"] });
      toast.success(editing ? "Đã cập nhật địa chỉ" : "Đã thêm địa chỉ mới");
      onOpenChange(false);
      onSaved?.(saved);
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể lưu địa chỉ"),
  });

  const { errors } = form.formState;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={form.handleSubmit((v) => saveMut.mutate(v))} noValidate>
          <DialogHeader>
            <DialogTitle>{editing ? "Chỉnh sửa địa chỉ" : "Thêm địa chỉ mới"}</DialogTitle>
            <DialogDescription>
              Địa chỉ được dùng cho cả đặt lịch dịch vụ tại nhà và giao hàng linh kiện.
            </DialogDescription>
          </DialogHeader>

          <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="addr-label">Nhãn địa chỉ</Label>
              <Input
                id="addr-label"
                placeholder="Nhà riêng, Văn phòng..."
                aria-invalid={Boolean(errors.label)}
                {...form.register("label")}
              />
              {errors.label ? (
                <p className="text-xs text-destructive-text">{errors.label.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="addr-recipient">Tên người nhận / liên hệ</Label>
              <Input
                id="addr-recipient"
                placeholder="Nguyễn Văn A"
                aria-invalid={Boolean(errors.recipientName)}
                {...form.register("recipientName")}
              />
              {errors.recipientName ? (
                <p className="text-xs text-destructive-text">{errors.recipientName.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="addr-phone">Số điện thoại</Label>
              <Input
                id="addr-phone"
                type="tel"
                placeholder="0901234567"
                aria-invalid={Boolean(errors.phoneNumber)}
                {...form.register("phoneNumber")}
              />
              {errors.phoneNumber ? (
                <p className="text-xs text-destructive-text">{errors.phoneNumber.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="addr-province">Tỉnh / Thành phố</Label>
              <NativeSelect
                id="addr-province"
                aria-invalid={Boolean(errors.provinceCode)}
                {...form.register("provinceCode", {
                  onChange: () => {
                    form.setValue("wardCode", "", { shouldValidate: false });
                  },
                })}
              >
                <NativeSelectOption value="">Chọn Tỉnh / Thành</NativeSelectOption>
                {provinces.map((p) => (
                  <NativeSelectOption key={p.officialCode} value={p.officialCode}>
                    {p.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {errors.provinceCode ? (
                <p className="text-xs text-destructive-text">{errors.provinceCode.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="addr-ward">Phường / Xã</Label>
              <NativeSelect
                id="addr-ward"
                disabled={!selectedProvince || wardsLoading}
                aria-invalid={Boolean(errors.wardCode)}
                {...form.register("wardCode")}
              >
                <NativeSelectOption value="">
                  {wardsLoading ? "Đang tải..." : "Chọn Phường / Xã"}
                </NativeSelectOption>
                {wards.map((w) => (
                  <NativeSelectOption key={w.officialCode} value={w.officialCode}>
                    {w.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {errors.wardCode ? (
                <p className="text-xs text-destructive-text">{errors.wardCode.message}</p>
              ) : null}
            </div>

            <div className="flex flex-col gap-1.5 sm:col-span-2">
              <Label htmlFor="addr-line">Số nhà, tên đường</Label>
              <Input
                id="addr-line"
                placeholder="VD: 123 Nguyễn Huệ, Chung cư A"
                aria-invalid={Boolean(errors.addressLine)}
                {...form.register("addressLine")}
              />
              {errors.addressLine ? (
                <p className="text-xs text-destructive-text">{errors.addressLine.message}</p>
              ) : null}
            </div>

            {!editing ? (
              <label className="flex items-center gap-2 text-xs text-foreground sm:col-span-2">
                <input
                  type="checkbox"
                  className="size-4 rounded border-border accent-primary"
                  {...form.register("defaultShipping")}
                />
                <span>Đặt làm địa chỉ mặc định</span>
              </label>
            ) : null}
          </div>

          <DialogFooter className="mt-5 gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={saveMut.isPending}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={saveMut.isPending}>
              {saveMut.isPending ? "Đang lưu..." : editing ? "Cập nhật" : "Lưu địa chỉ"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

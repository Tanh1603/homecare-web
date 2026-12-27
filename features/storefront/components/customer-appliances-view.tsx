"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, Pencil, Plus, RefreshCw, Search, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  customerClientApi,
  type DeviceSummary,
} from "@/features/storefront/api/storefront.client";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/shared/ui/dialog";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

const DEVICE_TYPE_LABELS = {
  AIR_CONDITIONER: "Điều hòa / Máy lạnh",
  WASHING_MACHINE: "Máy giặt",
  REFRIGERATOR: "Tủ lạnh",
  WATER_PURIFIER: "Máy lọc nước",
  WATER_HEATER: "Bình nóng lạnh",
  ELECTRICAL: "Điện dân dụng",
  PLUMBING: "Nước / Ống nước",
  OTHER_APPLIANCE: "Thiết bị gia dụng khác",
} as const;

type DeviceTypeCode = keyof typeof DEVICE_TYPE_LABELS;

const LEGACY_DEVICE_TYPE_LABELS: Readonly<Record<string, string>> = {
  AC: "Điều hòa / Máy lạnh",
  WATER_FILTER: "Máy lọc nước",
  MICROWAVE: "Lò vi sóng",
  OTHER: "Thiết bị gia dụng khác",
};

function formatDeviceTypeLabel(code?: string | null): string {
  const normalized = code?.trim().toUpperCase();
  if (!normalized) return DEVICE_TYPE_LABELS.OTHER_APPLIANCE;
  return (
    DEVICE_TYPE_LABELS[normalized as DeviceTypeCode] ??
    LEGACY_DEVICE_TYPE_LABELS[normalized] ??
    normalized
  );
}

function normalizeDeviceType(code?: string | null): DeviceTypeCode {
  const upper = (code ?? "").trim().toUpperCase();
  if (upper in DEVICE_TYPE_LABELS) return upper as DeviceTypeCode;
  if (upper === "AC") return "AIR_CONDITIONER";
  if (upper === "WATER_FILTER") return "WATER_PURIFIER";
  return "OTHER_APPLIANCE";
}

const applianceSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên thiết bị")
    .max(120, "Tên thiết bị tối đa 120 ký tự"),
  deviceType: z.enum([
    "AIR_CONDITIONER",
    "WASHING_MACHINE",
    "REFRIGERATOR",
    "WATER_PURIFIER",
    "WATER_HEATER",
    "ELECTRICAL",
    "PLUMBING",
    "OTHER_APPLIANCE",
  ]),
  brand: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập hãng sản xuất")
    .max(80, "Tên hãng tối đa 80 ký tự"),
  model: z.string().trim().max(80, "Model tối đa 80 ký tự").optional(),
  serialNumber: z.string().trim().max(80, "Số serial tối đa 80 ký tự").optional(),
});

type ApplianceFormValues = z.infer<typeof applianceSchema>;

export function CustomerAppliancesView() {
  const queryClient = useQueryClient();
  const [editingDevice, setEditingDevice] = React.useState<DeviceSummary | null>(null);
  const [deletingDevice, setDeletingDevice] = React.useState<DeviceSummary | null>(null);
  const [typeFilter, setTypeFilter] = React.useState<string>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  const { data: devices = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
    refetchOnWindowFocus: true,
  });

  const form = useForm<ApplianceFormValues>({
    resolver: zodResolver(applianceSchema),
    defaultValues: {
      name: "",
      deviceType: "AIR_CONDITIONER",
      brand: "",
      model: "",
      serialNumber: "",
    },
  });

  const editForm = useForm<ApplianceFormValues>({
    resolver: zodResolver(applianceSchema),
    defaultValues: {
      name: "",
      deviceType: "AIR_CONDITIONER",
      brand: "",
      model: "",
      serialNumber: "",
    },
  });

  React.useEffect(() => {
    if (!editingDevice) return;
    editForm.reset({
      name: editingDevice.name || "",
      deviceType: normalizeDeviceType(editingDevice.deviceType),
      brand: editingDevice.brand || "",
      model: editingDevice.model || "",
      serialNumber: editingDevice.serialNumber || "",
    });
  }, [editingDevice, editForm]);

  const createMut = useMutation({
    mutationFn: (values: ApplianceFormValues) =>
      customerClientApi.createDevice({
        name: values.name,
        deviceType: values.deviceType,
        brand: values.brand,
        model: values.model || undefined,
        serialNumber: values.serialNumber || undefined,
      }),
    onSuccess: () => {
      toast.success("Đã thêm thiết bị gia đình");
      form.reset({
        name: "",
        deviceType: "AIR_CONDITIONER",
        brand: "",
        model: "",
        serialNumber: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể thêm thiết bị"),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, values, version }: { id: string; values: ApplianceFormValues; version?: number }) =>
      customerClientApi.updateDevice(
        id,
        {
          name: values.name,
          deviceType: values.deviceType,
          brand: values.brand,
          model: values.model || undefined,
          serialNumber: values.serialNumber || undefined,
        },
        version
      ),
    onSuccess: () => {
      toast.success("Đã cập nhật thông tin thiết bị");
      setEditingDevice(null);
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể cập nhật thiết bị"),
  });

  const deleteMut = useMutation({
    mutationFn: (id: string) => customerClientApi.deleteDevice(id),
    onSuccess: () => {
      toast.success("Đã xóa thiết bị");
      setDeletingDevice(null);
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể xóa thiết bị"),
  });

  const { errors } = form.formState;
  const editErrors = editForm.formState.errors;

  const filteredDevices = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devices.filter((d) => {
      if (typeFilter !== "ALL" && normalizeDeviceType(d.deviceType) !== typeFilter) {
        return false;
      }
      if (q) {
        const hay = [d.name, d.brand, d.model, d.serialNumber, formatDeviceTypeLabel(d.deviceType)]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [devices, typeFilter, searchQuery]);

  const hasDeviceFilter = typeFilter !== "ALL" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form onSubmit={form.handleSubmit((values) => createMut.mutate(values))} noValidate>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="size-4 text-primary-text" aria-hidden="true" />
              Thêm thiết bị (không bắt buộc)
            </CardTitle>
            <CardDescription>
              Bạn vẫn có thể đặt dịch vụ hoặc mua sản phẩm mà không cần khai báo thiết bị.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-name">Tên thiết bị</Label>
                <Input
                  id="dev-name"
                  placeholder="VD: Máy lạnh phòng khách"
                  aria-invalid={Boolean(errors.name)}
                  {...form.register("name")}
                />
                {errors.name ? (
                  <p className="text-xs text-destructive-text">{errors.name.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-type">Loại thiết bị</Label>
                <NativeSelect id="dev-type" {...form.register("deviceType")}>
                  {Object.entries(DEVICE_TYPE_LABELS).map(([value, label]) => (
                    <NativeSelectOption key={value} value={value}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-brand">Hãng sản xuất</Label>
                <Input
                  id="dev-brand"
                  placeholder="VD: Daikin"
                  aria-invalid={Boolean(errors.brand)}
                  {...form.register("brand")}
                />
                {errors.brand ? (
                  <p className="text-xs text-destructive-text">{errors.brand.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-model">Model</Label>
                <Input
                  id="dev-model"
                  placeholder="Tùy chọn"
                  aria-invalid={Boolean(errors.model)}
                  {...form.register("model")}
                />
                {errors.model ? (
                  <p className="text-xs text-destructive-text">{errors.model.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-serial">Số Serial</Label>
                <Input
                  id="dev-serial"
                  placeholder="Tùy chọn"
                  aria-invalid={Boolean(errors.serialNumber)}
                  {...form.register("serialNumber")}
                />
                {errors.serialNumber ? (
                  <p className="text-xs text-destructive-text">{errors.serialNumber.message}</p>
                ) : null}
              </div>
            </div>
          </CardContent>
          <CardFooter>
            <Button type="submit" size="sm" loading={createMut.isPending}>
              {createMut.isPending ? "Đang lưu..." : "Lưu thiết bị"}
            </Button>
          </CardFooter>
        </form>
      </Card>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setTypeFilter("ALL")}
            className={cn(
              "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
              typeFilter === "ALL"
                ? "border-primary bg-primary text-primary-foreground"
                : "border-border bg-surface text-foreground hover:bg-secondary"
            )}
          >
            Tất cả ({devices.length})
          </button>
          {Object.entries(DEVICE_TYPE_LABELS).map(([code, label]) => {
            const count = devices.filter((d) => normalizeDeviceType(d.deviceType) === code).length;
            if (count === 0) return null;
            return (
              <button
                key={code}
                type="button"
                onClick={() => setTypeFilter(code)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                  typeFilter === code
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-foreground hover:bg-secondary"
                )}
              >
                {label} ({count})
              </button>
            );
          })}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên thiết bị, hãng, model, số serial..."
              className="pl-9 bg-surface"
            />
          </div>
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
            Làm mới
          </Button>
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Không thể tải danh sách thiết bị"
          onRetry={() => refetch()}
        />
      ) : filteredDevices.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title={hasDeviceFilter ? "Không có thiết bị phù hợp bộ lọc" : "Chưa có thiết bị nào"}
          description={
            hasDeviceFilter
              ? "Thử đổi loại thiết bị hoặc xóa từ khóa tìm kiếm."
              : "Lưu thiết bị gia đình để tra cứu lịch sử bảo trì và kiểm tra linh kiện tương thích."
          }
          action={
            hasDeviceFilter ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setTypeFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filteredDevices.map((d) => (
            <Card key={d.id} className="flex flex-col justify-between">
              <CardHeader>
                <CardTitle className="text-sm">{d.name || "Thiết bị gia đình"}</CardTitle>
                <CardDescription>
                  {formatDeviceTypeLabel(d.deviceType)}
                  {d.brand ? ` · ${d.brand}` : ""}
                  {d.model ? ` ${d.model}` : ""}
                </CardDescription>
              </CardHeader>
              {d.serialNumber ? (
                <CardContent className="pt-0">
                  <p className="font-mono text-xs text-muted-foreground">SN: {d.serialNumber}</p>
                </CardContent>
              ) : null}
              <CardFooter className="flex items-center justify-end gap-1.5 border-t border-border-subtle pt-3">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setEditingDevice(d)}
                  className="h-8 gap-1 text-xs"
                >
                  <Pencil className="size-3.5" aria-hidden="true" />
                  Sửa
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  onClick={() => setDeletingDevice(d)}
                  aria-label={`Xóa thiết bị ${d.name || ""}`}
                  className="h-8 text-xs text-destructive-text hover:text-destructive-text"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
              </CardFooter>
            </Card>
          ))}
        </div>
      )}

      {/* Edit Device Dialog */}
      <Dialog open={Boolean(editingDevice)} onOpenChange={(o) => !o && setEditingDevice(null)}>
        <DialogContent className="sm:max-w-lg">
          <form
            onSubmit={editForm.handleSubmit((values) => {
              if (!editingDevice) return;
              updateMut.mutate({ id: editingDevice.id, values, version: editingDevice.version });
            })}
            noValidate
          >
            <DialogHeader>
              <DialogTitle>Chỉnh sửa thiết bị</DialogTitle>
              <DialogDescription>
                Cập nhật tên, loại thiết bị, hãng sản xuất, model hoặc số serial.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="edit-dev-name">Tên thiết bị</Label>
                <Input
                  id="edit-dev-name"
                  aria-invalid={Boolean(editErrors.name)}
                  {...editForm.register("name")}
                />
                {editErrors.name ? (
                  <p className="text-xs text-destructive-text">{editErrors.name.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-type">Loại thiết bị</Label>
                <NativeSelect id="edit-dev-type" {...editForm.register("deviceType")}>
                  {Object.entries(DEVICE_TYPE_LABELS).map(([value, label]) => (
                    <NativeSelectOption key={value} value={value}>
                      {label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-brand">Hãng sản xuất</Label>
                <Input
                  id="edit-dev-brand"
                  aria-invalid={Boolean(editErrors.brand)}
                  {...editForm.register("brand")}
                />
                {editErrors.brand ? (
                  <p className="text-xs text-destructive-text">{editErrors.brand.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-model">Model</Label>
                <Input id="edit-dev-model" {...editForm.register("model")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-serial">Số Serial</Label>
                <Input id="edit-dev-serial" {...editForm.register("serialNumber")} />
              </div>
            </div>
            <DialogFooter className="mt-5 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={updateMut.isPending}
                onClick={() => setEditingDevice(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={updateMut.isPending}>
                {updateMut.isPending ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Device Confirm Dialog */}
      <Dialog open={Boolean(deletingDevice)} onOpenChange={(o) => !o && setDeletingDevice(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xóa thiết bị này?</DialogTitle>
            <DialogDescription>
              Thiết bị{" "}
              <span className="font-medium text-foreground">
                {deletingDevice?.name || "này"}
              </span>{" "}
              sẽ bị xóa khỏi danh sách của bạn (hoặc lưu trữ nếu đã gắn với lịch sử bảo hành).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={deleteMut.isPending}
              onClick={() => setDeletingDevice(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteMut.isPending}
              onClick={() => deletingDevice && deleteMut.mutate(deletingDevice.id)}
            >
              {deleteMut.isPending ? "Đang xóa..." : "Xóa thiết bị"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

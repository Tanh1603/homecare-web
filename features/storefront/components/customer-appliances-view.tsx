"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, Plus, RefreshCw } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { NativeSelect, NativeSelectOption } from "@/shared/ui/native-select";
import { Skeleton } from "@/shared/ui/skeleton";

// Mirrors HOUSEHOLD_DEVICE_CATEGORIES in homecare-mobile HouseholdDeviceSpecs.kt
// (distinct from provider-service ServiceCategory codes).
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
    DEVICE_TYPE_LABELS[normalized as keyof typeof DEVICE_TYPE_LABELS] ??
    LEGACY_DEVICE_TYPE_LABELS[normalized] ??
    normalized
  );
}

const createApplianceSchema = z.object({
  name: z.string().trim().min(1, "Vui lòng nhập tên thiết bị").max(120, "Tên thiết bị tối đa 120 ký tự"),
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
  brand: z.string().trim().max(80, "Tên hãng tối đa 80 ký tự").optional(),
  model: z.string().trim().max(80, "Model tối đa 80 ký tự").optional(),
});

type CreateApplianceFormValues = z.infer<typeof createApplianceSchema>;

export function CustomerAppliancesView() {
  const queryClient = useQueryClient();
  const { data: devices = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
    refetchOnWindowFocus: true,
  });

  const form = useForm<CreateApplianceFormValues>({
    resolver: zodResolver(createApplianceSchema),
    defaultValues: {
      name: "",
      deviceType: "AIR_CONDITIONER",
      brand: "",
      model: "",
    },
  });

  const createMut = useMutation({
    mutationFn: (values: CreateApplianceFormValues) =>
      customerClientApi.createDevice({
        name: values.name,
        deviceType: values.deviceType,
        brand: values.brand || undefined,
        model: values.model || undefined,
      }),
    onSuccess: () => {
      toast.success("Đã thêm thiết bị gia đình");
      form.reset({
        name: "",
        deviceType: "AIR_CONDITIONER",
        brand: "",
        model: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể thêm thiết bị"),
  });

  const { errors } = form.formState;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <form onSubmit={form.handleSubmit((values) => createMut.mutate(values))} noValidate>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Plus className="size-4 text-primary" aria-hidden="true" />
              Thêm thiết bị (không bắt buộc)
            </CardTitle>
            <CardDescription>
              Bạn vẫn có thể đặt dịch vụ hoặc mua sản phẩm mà không cần khai báo thiết bị.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-name">Tên thiết bị</Label>
                <Input
                  id="dev-name"
                  placeholder="VD: Máy lạnh phòng khách"
                  aria-invalid={Boolean(errors.name)}
                  {...form.register("name")}
                />
                {errors.name ? (
                  <p className="text-xs text-destructive">{errors.name.message}</p>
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
                  <p className="text-xs text-destructive">{errors.brand.message}</p>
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
                  <p className="text-xs text-destructive">{errors.model.message}</p>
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

      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Không thể tải danh sách thiết bị"
          onRetry={() => refetch()}
        />
      ) : devices.length === 0 ? (
        <EmptyState
          icon={Cpu}
          title="Chưa có thiết bị nào"
          description="Lưu thiết bị gia đình để tra cứu lịch sử bảo trì và kiểm tra linh kiện tương thích."
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((d) => (
            <Card key={d.id}>
              <CardHeader>
                <CardTitle className="text-sm">{d.name || "Thiết bị gia đình"}</CardTitle>
                <CardDescription>
                  {formatDeviceTypeLabel(d.deviceType)}
                  {d.brand ? ` · ${d.brand}` : ""}
                  {d.model ? ` ${d.model}` : ""}
                </CardDescription>
              </CardHeader>
              {d.serialNumber ? (
                <CardContent>
                  <p className="font-mono text-xs text-muted-foreground">SN: {d.serialNumber}</p>
                </CardContent>
              ) : null}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}

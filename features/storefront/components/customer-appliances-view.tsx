"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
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

export function CustomerAppliancesView() {
  const queryClient = useQueryClient();
  const { data: devices = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
    refetchOnWindowFocus: true,
  });

  const [name, setName] = React.useState("");
  const [deviceType, setDeviceType] = React.useState("AIR_CONDITIONER");
  const [brand, setBrand] = React.useState("");
  const [model, setModel] = React.useState("");

  const createMut = useMutation({
    mutationFn: () => {
      if (!name.trim()) {
        throw new Error("Vui lòng nhập tên thiết bị");
      }
      return customerClientApi.createDevice({
        name: name.trim(),
        deviceType: deviceType.trim() || "OTHER",
        brand: brand.trim() || undefined,
        model: model.trim() || undefined,
      });
    },
    onSuccess: () => {
      toast.success("Đã thêm thiết bị gia đình");
      setName("");
      setBrand("");
      setModel("");
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể thêm thiết bị"),
  });

  return (
    <div className="flex flex-col gap-6">
      <Card>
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
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Máy lạnh phòng khách"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dev-type">Loại thiết bị</Label>
              <NativeSelect
                id="dev-type"
                value={deviceType}
                onChange={(e) => setDeviceType(e.target.value)}
              >
                <NativeSelectOption value="AIR_CONDITIONER">Điều hòa / Máy lạnh</NativeSelectOption>
                <NativeSelectOption value="WASHING_MACHINE">Máy giặt</NativeSelectOption>
                <NativeSelectOption value="REFRIGERATOR">Tủ lạnh</NativeSelectOption>
                <NativeSelectOption value="WATER_HEATER">Bình nóng lạnh</NativeSelectOption>
                <NativeSelectOption value="WATER_FILTER">Máy lọc nước</NativeSelectOption>
                <NativeSelectOption value="OTHER">Khác</NativeSelectOption>
              </NativeSelect>
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dev-brand">Hãng sản xuất</Label>
              <Input
                id="dev-brand"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="VD: Daikin"
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="dev-model">Model</Label>
              <Input
                id="dev-model"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="Tùy chọn"
              />
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <Button size="sm" onClick={() => createMut.mutate()} disabled={createMut.isPending}>
            {createMut.isPending ? "Đang lưu..." : "Lưu thiết bị"}
          </Button>
        </CardFooter>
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
                  {d.deviceType || "OTHER"}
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

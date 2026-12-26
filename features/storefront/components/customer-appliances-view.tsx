"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Cpu, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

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
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <Plus className="size-4 text-primary" />
          Thêm thiết bị (không bắt buộc)
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          Bạn vẫn có thể đặt dịch vụ hoặc mua sản phẩm mà không cần khai báo thiết bị.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="dev-name">Tên thiết bị</Label>
            <Input id="dev-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Máy lạnh phòng khách" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dev-type">Loại thiết bị</Label>
            <select
              id="dev-type"
              value={deviceType}
              onChange={(e) => setDeviceType(e.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              <option value="AIR_CONDITIONER">Điều hòa / Máy lạnh</option>
              <option value="WASHING_MACHINE">Máy giặt</option>
              <option value="REFRIGERATOR">Tủ lạnh</option>
              <option value="WATER_HEATER">Bình nóng lạnh</option>
              <option value="WATER_FILTER">Máy lọc nước</option>
              <option value="OTHER">Khác</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dev-brand">Hãng sản xuất</Label>
            <Input id="dev-brand" value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="VD: Daikin" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="dev-model">Model</Label>
            <Input id="dev-model" value={model} onChange={(e) => setModel(e.target.value)} placeholder="Tùy chọn" />
          </div>
        </div>
        <Button className="mt-4" size="sm" onClick={() => createMut.mutate()} disabled={createMut.isPending}>
          {createMut.isPending ? "Đang lưu..." : "Lưu thiết bị"}
        </Button>
      </section>

      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải danh sách thiết bị…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">Không thể tải danh sách thiết bị.</p>
      ) : devices.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center space-y-2">
          <Cpu className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chưa có thiết bị nào được lưu.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {devices.map((d) => (
            <div key={d.id} className="rounded-xl border border-border bg-surface p-4">
              <p className="font-semibold">{d.name || "Thiết bị gia đình"}</p>
              <p className="mt-1 text-xs text-muted-foreground">
                {d.deviceType || "OTHER"}
                {d.brand ? ` · ${d.brand}` : ""}
                {d.model ? ` ${d.model}` : ""}
              </p>
              {d.serialNumber ? (
                <p className="mt-2 font-mono text-[11px] text-muted-foreground">
                  SN: {d.serialNumber}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

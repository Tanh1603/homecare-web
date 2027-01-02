"use client";

import * as React from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Cpu,
  Home,
  MapPin,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  customerClientApi,
  type DeviceSummary,
  type HouseholdSummary,
} from "@/features/storefront/api/storefront.client";
import { AddressFormDialog } from "@/features/storefront/components/address-form-dialog";
import { AddressesSection } from "@/features/storefront/components/addresses-section";
import { cn } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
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
import { StatusBadge } from "@/shared/ui/status-badge";
import { Textarea } from "@/shared/ui/textarea";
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
  FRIDGE: "Tủ lạnh",
  WASHER: "Máy giặt",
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
  if (upper === "FRIDGE") return "REFRIGERATOR";
  if (upper === "WASHER") return "WASHING_MACHINE";
  if (upper === "WATER_FILTER") return "WATER_PURIFIER";
  return "OTHER_APPLIANCE";
}

const householdSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập tên hộ gia đình")
    .max(120, "Tên hộ gia đình tối đa 120 ký tự"),
  address: z.string().trim().max(255, "Địa chỉ tối đa 255 ký tự").optional(),
  defaultServiceAddressId: z.string().optional(),
});

const applianceSchema = z.object({
  householdId: z.string().optional(),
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

type HouseholdFormValues = z.infer<typeof householdSchema>;
type ApplianceFormValues = z.infer<typeof applianceSchema>;

export function CustomerAppliancesView() {
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = React.useState<"households" | "addresses">("households");
  const [selectedHouseholdId, setSelectedHouseholdId] = React.useState<string>("ALL");

  // Household modal state
  const [hhDialogOpen, setHhDialogOpen] = React.useState(false);
  const [editingHh, setEditingHh] = React.useState<HouseholdSummary | null>(null);
  const [deletingHh, setDeletingHh] = React.useState<HouseholdSummary | null>(null);
  const [inlineAddrDialogOpen, setInlineAddrDialogOpen] = React.useState(false);

  // Device modal & filter state
  const [createDeviceOpen, setCreateDeviceOpen] = React.useState(false);
  const [editingDevice, setEditingDevice] = React.useState<DeviceSummary | null>(null);
  const [deletingDevice, setDeletingDevice] = React.useState<DeviceSummary | null>(null);
  const [claimDevice, setClaimDevice] = React.useState<DeviceSummary | null>(null);
  const [claimCategory, setClaimCategory] = React.useState("PRODUCT_WARRANTY");
  const [claimIssuer, setClaimIssuer] = React.useState("MANUFACTURER");
  const [claimSerial, setClaimSerial] = React.useState("");
  const [claimIssue, setClaimIssue] = React.useState("");

  const { data: warrantyClaims = [], refetch: refetchWarrantyClaims } = useQuery({
    queryKey: ["customer-warranty-claims"],
    queryFn: () => customerClientApi.listMyWarrantyClaims(),
    retry: false,
  });

  const submitWarrantyClaimMut = useMutation({
    mutationFn: () => {
      if (!claimDevice) throw new Error("Thiếu thông tin thiết bị");
      if (!claimIssue.trim()) throw new Error("Vui lòng mô tả sự cố cần bảo hành");
      return customerClientApi.submitWarrantyClaim({
        deviceId: claimDevice.id,
        warrantyCategory: claimCategory,
        warrantyIssuer: claimIssuer,
        referenceSerial: claimSerial.trim() || claimDevice.serialNumber || undefined,
        issueDescription: claimIssue.trim(),
      });
    },
    onSuccess: () => {
      toast.success("Đã gửi yêu cầu bảo hành. Đơn vị phụ trách sẽ xác minh và phản hồi.");
      setClaimDevice(null);
      setClaimIssue("");
      void refetchWarrantyClaims();
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể gửi yêu cầu bảo hành"),
  });
  const [typeFilter, setTypeFilter] = React.useState<string>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  const { data: households = [], isLoading: hhLoading } = useQuery({
    queryKey: ["customer-households"],
    queryFn: () => customerClientApi.listHouseholds(),
  });

  const { data: addresses = [] } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  const {
    data: devices = [],
    isLoading: devLoading,
    isError: devError,
    refetch: refetchDevices,
  } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
    refetchOnWindowFocus: true,
  });

  const addressById = React.useMemo(
    () => new Map(addresses.map((a) => [a.id, a])),
    [addresses]
  );

  const householdById = React.useMemo(
    () => new Map(households.map((h) => [h.id, h])),
    [households]
  );

  const effectiveSelectedHouseholdId =
    selectedHouseholdId !== "ALL" && householdById.has(selectedHouseholdId)
      ? selectedHouseholdId
      : "ALL";

  const selectedHousehold =
    effectiveSelectedHouseholdId !== "ALL"
      ? householdById.get(effectiveSelectedHouseholdId) ?? null
      : null;

  const hhForm = useForm<HouseholdFormValues>({
    resolver: zodResolver(householdSchema),
    defaultValues: { name: "", address: "", defaultServiceAddressId: "" },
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
      const defAddr = addresses.find((a) => a.defaultShipping ?? a.isDefault);
      hhForm.reset({
        name: "",
        address: "",
        defaultServiceAddressId: defAddr?.id ?? "",
      });
    }
  }, [hhDialogOpen, editingHh, hhForm, addresses]);

  const deviceForm = useForm<ApplianceFormValues>({
    resolver: zodResolver(applianceSchema),
    defaultValues: {
      householdId: "",
      name: "",
      deviceType: "AIR_CONDITIONER",
      brand: "",
      model: "",
      serialNumber: "",
    },
  });

  React.useEffect(() => {
    if (!createDeviceOpen) return;
    deviceForm.reset({
      householdId:
        effectiveSelectedHouseholdId !== "ALL"
          ? effectiveSelectedHouseholdId
          : households[0]?.id ?? "",
      name: "",
      deviceType: "AIR_CONDITIONER",
      brand: "",
      model: "",
      serialNumber: "",
    });
  }, [createDeviceOpen, effectiveSelectedHouseholdId, households, deviceForm]);

  const editDeviceForm = useForm<ApplianceFormValues>({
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
    editDeviceForm.reset({
      householdId: editingDevice.householdId ?? "",
      name: editingDevice.name || "",
      deviceType: normalizeDeviceType(editingDevice.deviceType),
      brand: editingDevice.brand || "",
      model: editingDevice.model || "",
      serialNumber: editingDevice.serialNumber || "",
    });
  }, [editingDevice, editDeviceForm]);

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
    onSuccess: (saved) => {
      toast.success(editingHh ? "Đã cập nhật hộ gia đình" : "Đã thêm hộ gia đình");
      setHhDialogOpen(false);
      setEditingHh(null);
      if (saved?.id) {
        setSelectedHouseholdId(saved.id);
      }
      void queryClient.invalidateQueries({ queryKey: ["customer-households"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể lưu hộ gia đình"),
  });

  const deleteHhMut = useMutation({
    mutationFn: (id: string) => customerClientApi.deleteHousehold(id),
    onSuccess: (_data, deletedId) => {
      setDeletingHh(null);
      if (selectedHouseholdId === deletedId) {
        setSelectedHouseholdId("ALL");
      }
      toast.success("Đã xóa hộ gia đình");
      void queryClient.invalidateQueries({ queryKey: ["customer-households"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể xóa hộ gia đình"),
  });

  const createDeviceMut = useMutation({
    mutationFn: (values: ApplianceFormValues) =>
      customerClientApi.createDevice({
        householdId: values.householdId || undefined,
        name: values.name,
        deviceType: values.deviceType,
        brand: values.brand,
        model: values.model || undefined,
        serialNumber: values.serialNumber || undefined,
      }),
    onSuccess: () => {
      toast.success("Đã thêm thiết bị gia đình");
      setCreateDeviceOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể thêm thiết bị"),
  });

  const updateDeviceMut = useMutation({
    mutationFn: ({
      id,
      values,
      version,
    }: {
      id: string;
      values: ApplianceFormValues;
      version?: number;
    }) =>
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
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật thiết bị"),
  });

  const deleteDeviceMut = useMutation({
    mutationFn: (id: string) => customerClientApi.deleteDevice(id),
    onSuccess: () => {
      toast.success("Đã xóa thiết bị");
      setDeletingDevice(null);
      void queryClient.invalidateQueries({ queryKey: ["customer-devices"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể xóa thiết bị"),
  });

  const devicesInSelectedHousehold = React.useMemo(() => {
    if (effectiveSelectedHouseholdId === "ALL") return devices;
    return devices.filter((d) => d.householdId === effectiveSelectedHouseholdId);
  }, [devices, effectiveSelectedHouseholdId]);

  const filteredDevices = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return devicesInSelectedHousehold.filter((d) => {
      if (typeFilter !== "ALL" && normalizeDeviceType(d.deviceType) !== typeFilter) {
        return false;
      }
      if (q) {
        const hay = [
          d.name,
          d.brand,
          d.model,
          d.serialNumber,
          formatDeviceTypeLabel(d.deviceType),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [devicesInSelectedHousehold, typeFilter, searchQuery]);

  const hasDeviceFilter = typeFilter !== "ALL" || searchQuery.trim().length > 0;
  const hhErrors = hhForm.formState.errors;
  const devErrors = deviceForm.formState.errors;
  const editDevErrors = editDeviceForm.formState.errors;

  const selectedHouseholdAddress = selectedHousehold?.defaultServiceAddressId
    ? addressById.get(selectedHousehold.defaultServiceAddressId)
    : null;

  return (
    <div className="flex flex-col gap-6">
      {/* Top workspace tabs matching Mobile: Hộ gia đình & Thiết bị | Sổ địa chỉ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Chế độ quản lý"
          className="inline-flex rounded-xl border border-border bg-surface p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "households"}
            onClick={() => setActiveTab("households")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "households"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Home className="size-3.5" aria-hidden="true" />
            Hộ gia đình & Thiết bị
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "addresses"}
            onClick={() => setActiveTab("addresses")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "addresses"
                ? "bg-primary text-primary-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <MapPin className="size-3.5" aria-hidden="true" />
            Sổ địa chỉ ({addresses.length})
          </button>
        </div>

        {activeTab === "households" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setEditingHh(null);
                setHhDialogOpen(true);
              }}
              className="gap-1.5"
            >
              <Home className="size-3.5" aria-hidden="true" />
              Thêm hộ gia đình
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => setCreateDeviceOpen(true)}
              className="gap-1.5"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              Thêm thiết bị
            </Button>
          </div>
        ) : null}
      </div>

      {activeTab === "addresses" ? (
        <AddressesSection />
      ) : (
        <>
          {/* Household Switcher Bar (Mobile-style: pick a home to filter its devices) */}
          <Card>
            <CardContent className="space-y-4 py-4">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedHouseholdId("ALL");
                    setTypeFilter("ALL");
                  }}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                    effectiveSelectedHouseholdId === "ALL"
                      ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                      : "border-border bg-surface text-foreground hover:bg-secondary"
                  )}
                >
                  <span>Tất cả hộ gia đình</span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                      effectiveSelectedHouseholdId === "ALL"
                        ? "bg-white/20 text-white"
                        : "bg-surface-secondary text-muted-foreground"
                    )}
                  >
                    {devices.length}
                  </span>
                </button>

                {hhLoading ? (
                  <Skeleton className="h-8 w-36 rounded-full" />
                ) : (
                  households.map((hh) => {
                    const active = effectiveSelectedHouseholdId === hh.id;
                    const count = devices.filter((d) => d.householdId === hh.id).length;
                    return (
                      <button
                        key={hh.id}
                        type="button"
                        onClick={() => {
                          setSelectedHouseholdId(hh.id);
                          setTypeFilter("ALL");
                        }}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-primary text-primary-foreground shadow-2xs"
                            : "border-border bg-surface text-foreground hover:bg-secondary"
                        )}
                      >
                        <Home className="size-3.5" aria-hidden="true" />
                        <span>{hh.name}</span>
                        <span
                          className={cn(
                            "rounded-full px-1.5 py-0.5 text-[10px] tabular-nums",
                            active
                              ? "bg-white/20 text-white"
                              : "bg-surface-secondary text-muted-foreground"
                          )}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Selected household address & actions */}
              {selectedHousehold ? (
                <div className="flex flex-col gap-3 rounded-lg border border-border-subtle bg-surface-secondary px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-foreground">
                      {selectedHousehold.name}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <MapPin className="size-3.5 shrink-0 text-primary-text" aria-hidden="true" />
                      <span className="truncate">
                        {selectedHouseholdAddress?.formattedAddress ||
                          selectedHousehold.address ||
                          "Chưa gắn địa chỉ mặc định"}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setEditingHh(selectedHousehold);
                        setHhDialogOpen(true);
                      }}
                      className="h-8 gap-1 text-xs"
                    >
                      <Pencil className="size-3.5" aria-hidden="true" />
                      Sửa nhà
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeletingHh(selectedHousehold)}
                      aria-label={`Xóa hộ gia đình ${selectedHousehold.name}`}
                      className="h-8 text-xs text-destructive-text hover:text-destructive-text"
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </div>
              ) : households.length === 0 && !hhLoading ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border px-4 py-3 text-xs text-muted-foreground">
                  <span>
                    Tạo hộ gia đình (VD: Nhà riêng, Căn hộ) để phân nhóm thiết bị và gắn sẵn địa chỉ sửa chữa.
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingHh(null);
                      setHhDialogOpen(true);
                    }}
                    className="h-8 text-xs"
                  >
                    Tạo hộ gia đình đầu tiên
                  </Button>
                </div>
              ) : null}
            </CardContent>
          </Card>

          {/* Devices section */}
          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="flex items-center gap-2 text-base">
                <Cpu className="size-4 text-primary-text" aria-hidden="true" />
                {selectedHousehold
                  ? `Thiết bị tại ${selectedHousehold.name} (${filteredDevices.length})`
                  : `Tất cả thiết bị (${filteredDevices.length})`}
              </CardTitle>

              <div className="relative w-full sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Tìm thiết bị, hãng, model..."
                  className="h-9 bg-surface pl-9 text-xs"
                />
              </div>
            </CardHeader>

            <CardContent className="flex flex-col gap-4">
              {devicesInSelectedHousehold.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTypeFilter("ALL")}
                    className={cn(
                      "rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
                      typeFilter === "ALL"
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-surface text-foreground hover:bg-secondary"
                    )}
                  >
                    Tất cả ({devicesInSelectedHousehold.length})
                  </button>
                  {Object.entries(DEVICE_TYPE_LABELS).map(([code, label]) => {
                    const count = devicesInSelectedHousehold.filter(
                      (d) => normalizeDeviceType(d.deviceType) === code
                    ).length;
                    if (count === 0) return null;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setTypeFilter(code)}
                        className={cn(
                          "rounded-full border px-3 py-1 text-xs font-medium transition-colors cursor-pointer",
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
              ) : null}

              {devLoading ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  <Skeleton className="h-28 w-full rounded-xl" />
                  <Skeleton className="h-28 w-full rounded-xl" />
                  <Skeleton className="h-28 w-full rounded-xl" />
                </div>
              ) : devError ? (
                <ErrorState
                  title="Không thể tải danh sách thiết bị"
                  onRetry={() => refetchDevices()}
                />
              ) : filteredDevices.length === 0 ? (
                <EmptyState
                  icon={Cpu}
                  title={
                    hasDeviceFilter
                      ? "Không có thiết bị phù hợp bộ lọc"
                      : selectedHousehold
                        ? `Chưa có thiết bị nào tại ${selectedHousehold.name}`
                        : "Chưa có thiết bị nào"
                  }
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
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => setCreateDeviceOpen(true)}
                      >
                        Thêm thiết bị đầu tiên
                      </Button>
                    )
                  }
                />
              ) : (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {filteredDevices.map((d) => {
                    const home = d.householdId ? householdById.get(d.householdId) : null;
                    return (
                      <Card key={d.id} className="flex flex-col justify-between">
                        <CardHeader className="pb-2">
                          <div className="flex flex-wrap items-center justify-between gap-1.5">
                            <Badge variant="secondary" className="text-[11px]">
                              {formatDeviceTypeLabel(d.deviceType)}
                            </Badge>
                            {effectiveSelectedHouseholdId === "ALL" && home ? (
                              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                                <Home className="size-3" aria-hidden="true" />
                                {home.name}
                              </span>
                            ) : null}
                          </div>
                          <CardTitle className="mt-1.5 text-base">
                            {d.name || "Thiết bị gia đình"}
                          </CardTitle>
                          <CardDescription className="text-xs">
                            {[d.brand, d.model].filter(Boolean).join(" · ") || "Chưa rõ hãng"}
                            {d.serialNumber ? ` · SN: ${d.serialNumber}` : ""}
                          </CardDescription>
                        </CardHeader>
                        <CardFooter className="flex-wrap justify-end gap-1 border-t border-border-subtle pt-3">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setClaimDevice(d);
                              setClaimCategory("PRODUCT_WARRANTY");
                              setClaimIssuer("MANUFACTURER");
                              setClaimSerial(d.serialNumber || "");
                              setClaimIssue("");
                            }}
                            className="h-8 gap-1 text-xs"
                          >
                            <ShieldCheck className="size-3.5" aria-hidden="true" />
                            Bảo hành
                          </Button>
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
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      {/* Create / Edit Household Dialog */}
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
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="hh-addr-id">Địa chỉ mặc định từ sổ địa chỉ</Label>
                  <button
                    type="button"
                    onClick={() => setInlineAddrDialogOpen(true)}
                    className="text-xs font-semibold text-primary-text hover:underline cursor-pointer"
                  >
                    + Tạo địa chỉ mới
                  </button>
                </div>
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

      {/* Inline Address creation while creating/editing a Household */}
      <AddressFormDialog
        open={inlineAddrDialogOpen}
        onOpenChange={setInlineAddrDialogOpen}
        onSaved={(saved) => {
          hhForm.setValue("defaultServiceAddressId", saved.id);
        }}
      />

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

      {/* Create Device Dialog */}
      <Dialog open={createDeviceOpen} onOpenChange={setCreateDeviceOpen}>
        <DialogContent className="sm:max-w-lg">
          <form
            onSubmit={deviceForm.handleSubmit((values) => createDeviceMut.mutate(values))}
            noValidate
          >
            <DialogHeader>
              <DialogTitle>Thêm thiết bị gia đình</DialogTitle>
              <DialogDescription>
                Gắn thiết bị vào hộ gia đình để đặt sửa chữa nhanh hơn và theo dõi lịch sử bảo hành.
              </DialogDescription>
            </DialogHeader>
            <div className="mt-4 grid gap-3.5 sm:grid-cols-2">
              {households.length > 0 ? (
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <Label htmlFor="dev-household">Thuộc hộ gia đình</Label>
                  <NativeSelect id="dev-household" {...deviceForm.register("householdId")}>
                    <NativeSelectOption value="">Mặc định</NativeSelectOption>
                    {households.map((hh) => (
                      <NativeSelectOption key={hh.id} value={hh.id}>
                        {hh.name}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}
              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="dev-name">Tên thiết bị</Label>
                <Input
                  id="dev-name"
                  placeholder="VD: Máy lạnh phòng khách"
                  aria-invalid={Boolean(devErrors.name)}
                  {...deviceForm.register("name")}
                />
                {devErrors.name ? (
                  <p className="text-xs text-destructive-text">{devErrors.name.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-type">Loại thiết bị</Label>
                <NativeSelect id="dev-type" {...deviceForm.register("deviceType")}>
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
                  aria-invalid={Boolean(devErrors.brand)}
                  {...deviceForm.register("brand")}
                />
                {devErrors.brand ? (
                  <p className="text-xs text-destructive-text">{devErrors.brand.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-model">Model</Label>
                <Input
                  id="dev-model"
                  placeholder="Tùy chọn"
                  aria-invalid={Boolean(devErrors.model)}
                  {...deviceForm.register("model")}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="dev-serial">Số Serial</Label>
                <Input
                  id="dev-serial"
                  placeholder="Tùy chọn"
                  aria-invalid={Boolean(devErrors.serialNumber)}
                  {...deviceForm.register("serialNumber")}
                />
              </div>
            </div>
            <DialogFooter className="mt-5 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={createDeviceMut.isPending}
                onClick={() => setCreateDeviceOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={createDeviceMut.isPending}>
                {createDeviceMut.isPending ? "Đang lưu..." : "Lưu thiết bị"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Edit Device Dialog */}
      <Dialog open={Boolean(editingDevice)} onOpenChange={(o) => !o && setEditingDevice(null)}>
        <DialogContent className="sm:max-w-lg">
          <form
            onSubmit={editDeviceForm.handleSubmit((values) => {
              if (!editingDevice) return;
              updateDeviceMut.mutate({
                id: editingDevice.id,
                values,
                version: editingDevice.version,
              });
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
                  aria-invalid={Boolean(editDevErrors.name)}
                  {...editDeviceForm.register("name")}
                />
                {editDevErrors.name ? (
                  <p className="text-xs text-destructive-text">{editDevErrors.name.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-type">Loại thiết bị</Label>
                <NativeSelect id="edit-dev-type" {...editDeviceForm.register("deviceType")}>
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
                  aria-invalid={Boolean(editDevErrors.brand)}
                  {...editDeviceForm.register("brand")}
                />
                {editDevErrors.brand ? (
                  <p className="text-xs text-destructive-text">{editDevErrors.brand.message}</p>
                ) : null}
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-model">Model</Label>
                <Input id="edit-dev-model" {...editDeviceForm.register("model")} />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="edit-dev-serial">Số Serial</Label>
                <Input id="edit-dev-serial" {...editDeviceForm.register("serialNumber")} />
              </div>
            </div>
            <DialogFooter className="mt-5 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={updateDeviceMut.isPending}
                onClick={() => setEditingDevice(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={updateDeviceMut.isPending}>
                {updateDeviceMut.isPending ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Delete Device Confirm Dialog */}
      {warrantyClaims.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Yêu cầu bảo hành đã gửi ({warrantyClaims.length})
            </CardTitle>
            <CardDescription>
              Theo dõi trạng thái xác minh bảo hành sản phẩm và bảo hành tay nghề dịch vụ.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {warrantyClaims.map((claim) => (
              <div
                key={claim.id}
                className="flex flex-col gap-1 rounded-lg border border-border-subtle p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={claim.claimStatus || "SUBMITTED"} />
                    <span className="font-mono text-xs text-muted-foreground">
                      #{claim.id.slice(0, 8)}
                    </span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {claim.warrantyCategory === "WORKMANSHIP_WARRANTY"
                      ? "Bảo hành tay nghề"
                      : claim.warrantyCategory === "PARTS_WARRANTY"
                        ? "Bảo hành linh kiện"
                        : "Bảo hành sản phẩm"}
                  </span>
                </div>
                {claim.issueDescription ? (
                  <p className="text-xs text-muted-foreground">{claim.issueDescription}</p>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {/* Submit Warranty Claim Dialog */}
      <Dialog open={Boolean(claimDevice)} onOpenChange={(o) => !o && setClaimDevice(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Gửi yêu cầu bảo hành</DialogTitle>
            <DialogDescription>
              Thiết bị: <span className="font-medium text-foreground">{claimDevice?.name}</span>.
              Yêu cầu bảo hành sửa chữa sẽ tạo lịch xử lý độc lập sau khi được xác minh.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="wc-category">Loại bảo hành</Label>
              <NativeSelect
                id="wc-category"
                value={claimCategory}
                onChange={(e) => setClaimCategory(e.target.value)}
              >
                <NativeSelectOption value="PRODUCT_WARRANTY">Bảo hành sản phẩm</NativeSelectOption>
                <NativeSelectOption value="WORKMANSHIP_WARRANTY">Bảo hành tay nghề dịch vụ</NativeSelectOption>
                <NativeSelectOption value="PARTS_WARRANTY">Bảo hành linh kiện thay thế</NativeSelectOption>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wc-issuer">Đơn vị bảo hành</Label>
              <NativeSelect
                id="wc-issuer"
                value={claimIssuer}
                onChange={(e) => setClaimIssuer(e.target.value)}
              >
                <NativeSelectOption value="MANUFACTURER">Hãng sản xuất</NativeSelectOption>
                <NativeSelectOption value="PROVIDER">Đơn vị cung cấp dịch vụ</NativeSelectOption>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wc-serial">Số sê-ri thiết bị (tùy chọn)</Label>
              <Input
                id="wc-serial"
                value={claimSerial}
                onChange={(e) => setClaimSerial(e.target.value)}
                placeholder="VD: SN-DAIKIN-2026-001"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="wc-issue">Mô tả sự cố (bắt buộc)</Label>
              <Textarea
                id="wc-issue"
                rows={3}
                value={claimIssue}
                onChange={(e) => setClaimIssue(e.target.value)}
                placeholder="Mô tả dấu hiệu hỏng hóc và thời điểm phát sinh..."
              />
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={submitWarrantyClaimMut.isPending}
              onClick={() => setClaimDevice(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              disabled={submitWarrantyClaimMut.isPending || !claimIssue.trim()}
              onClick={() => submitWarrantyClaimMut.mutate()}
            >
              {submitWarrantyClaimMut.isPending ? "Đang gửi..." : "Gửi yêu cầu bảo hành"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
              disabled={deleteDeviceMut.isPending}
              onClick={() => setDeletingDevice(null)}
            >
              Hủy
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleteDeviceMut.isPending}
              onClick={() => deletingDevice && deleteDeviceMut.mutate(deletingDevice.id)}
            >
              {deleteDeviceMut.isPending ? "Đang xóa..." : "Xóa thiết bị"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

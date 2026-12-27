"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, Plus, RefreshCw, Search, XCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { AddressFormDialog } from "@/features/storefront/components/address-form-dialog";
import {
  formatDurationMinutes,
  formatServicePrice,
  resolveServiceImage,
} from "@/features/storefront/lib/catalog-format";
import { MediaFrame } from "@/features/storefront/components/media-frame";
import { cn, formatDateTime, formatVnd } from "@/shared/lib/utils";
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
import { StatusBadge } from "@/shared/ui/status-badge";

const createBookingSchema = z.object({
  addressId: z.string().min(1, "Vui lòng chọn địa chỉ thực hiện"),
  startLocal: z
    .string()
    .min(1, "Vui lòng chọn thời gian hẹn")
    .refine((val) => !Number.isNaN(new Date(val).getTime()), "Thời gian hẹn không hợp lệ"),
  deviceId: z.string().optional(),
  notes: z.string().max(1000, "Ghi chú tối đa 1000 ký tự").optional(),
});

type CreateBookingFormValues = z.infer<typeof createBookingSchema>;

type BookingStatusTab = "ALL" | "ACTIVE" | "PENDING_ACCEPTANCE" | "COMPLETED" | "CANCELLED";

const BOOKING_TABS: Array<{ id: BookingStatusTab; label: string }> = [
  { id: "ALL", label: "Tất cả" },
  { id: "ACTIVE", label: "Đang diễn ra" },
  { id: "PENDING_ACCEPTANCE", label: "Chờ nghiệm thu" },
  { id: "COMPLETED", label: "Hoàn thành" },
  { id: "CANCELLED", label: "Đã hủy" },
];

function matchesBookingTab(status: string, tab: BookingStatusTab): boolean {
  if (tab === "ALL") return true;
  const st = status.toUpperCase();
  switch (tab) {
    case "ACTIVE":
      return ["REQUESTED", "PENDING", "ASSIGNED", "CONFIRMED", "IN_PROGRESS", "WAITING_FOR_PARTS"].includes(st);
    case "PENDING_ACCEPTANCE":
      return st === "COMPLETED_PENDING_ACCEPTANCE";
    case "COMPLETED":
      return ["COMPLETED", "ACCEPTED"].includes(st);
    case "CANCELLED":
      return ["CANCELLED", "REJECTED", "CLOSED_UNRESOLVED"].includes(st);
    default:
      return true;
  }
}

export function CustomerBookingsView({ initialServiceId }: { initialServiceId?: string }) {
  const queryClient = useQueryClient();
  const [addrDialogOpen, setAddrDialogOpen] = React.useState(false);
  const [statusTab, setStatusTab] = React.useState<BookingStatusTab>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const { data: bookings = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-bookings"],
    queryFn: () => customerClientApi.listBookings(),
    refetchOnWindowFocus: true,
  });
  const { data: selectedService } = useQuery({
    queryKey: ["customer-booking-service", initialServiceId],
    queryFn: () => customerClientApi.getService(initialServiceId!),
    enabled: Boolean(initialServiceId),
  });
  const { data: addresses = [] } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
    enabled: Boolean(initialServiceId),
  });
  const { data: devices = [] } = useQuery({
    queryKey: ["customer-devices"],
    queryFn: () => customerClientApi.listDevices(),
    enabled: Boolean(initialServiceId),
  });

  const defaultAddressId =
    (addresses.find((a) => a.defaultShipping ?? a.isDefault) ?? addresses[0])?.id || "";

  const form = useForm<CreateBookingFormValues>({
    resolver: zodResolver(createBookingSchema),
    defaultValues: {
      addressId: "",
      startLocal: "",
      deviceId: "",
      notes: "",
    },
  });

  React.useEffect(() => {
    if (defaultAddressId && !form.getValues("addressId")) {
      form.setValue("addressId", defaultAddressId, { shouldValidate: false });
    }
  }, [defaultAddressId, form]);

  const createMut = useMutation({
    mutationFn: async (values: CreateBookingFormValues) => {
      if (!initialServiceId) {
        throw new Error("Thiếu mã dịch vụ cần đặt lịch");
      }
      const start = new Date(values.startLocal);
      const durationMinutes =
        selectedService?.estimatedDurationMinutes && selectedService.estimatedDurationMinutes > 0
          ? selectedService.estimatedDurationMinutes
          : 120;
      const end = new Date(start.getTime() + durationMinutes * 60 * 1000);
      return customerClientApi.createBooking({
        serviceId: initialServiceId,
        serviceAddressId: values.addressId,
        preferredStart: start.toISOString(),
        preferredEnd: end.toISOString(),
        deviceId: values.deviceId || null,
        notes: values.notes?.trim() || undefined,
        clientRequestId: `web-bk-${crypto.randomUUID()}`,
      });
    },
    onSuccess: () => {
      toast.success("Đặt lịch dịch vụ thành công");
      form.reset({
        addressId: defaultAddressId,
        startLocal: "",
        deviceId: "",
        notes: "",
      });
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể đặt lịch"),
  });

  const acceptMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) =>
      customerClientApi.acceptCompletion(id, version),
    onSuccess: () => {
      toast.success("Đã nghiệm thu hoàn tất dịch vụ");
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể nghiệm thu"),
  });

  const cancelMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) =>
      customerClientApi.cancelBooking(id, "Khách hàng hủy từ Web", version),
    onSuccess: () => {
      toast.success("Đã hủy lịch hẹn");
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể hủy lịch"),
  });

  const { errors } = form.formState;

  const bookingCounts = React.useMemo(() => {
    const counts: Record<BookingStatusTab, number> = {
      ALL: bookings.length,
      ACTIVE: 0,
      PENDING_ACCEPTANCE: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const bk of bookings) {
      for (const t of BOOKING_TABS) {
        if (t.id !== "ALL" && matchesBookingTab(bk.status, t.id)) {
          counts[t.id] += 1;
        }
      }
    }
    return counts;
  }, [bookings]);

  const filteredBookings = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((bk) => {
      if (!matchesBookingTab(bk.status, statusTab)) return false;
      if (q) {
        const hay = [bk.bookingCode, bk.id, bk.serviceName, bk.providerName]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, statusTab, searchQuery]);

  const hasBookingFilter = statusTab !== "ALL" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-6">
      {initialServiceId ? (
        <Card className="border-primary/40">
          <form onSubmit={form.handleSubmit((values) => createMut.mutate(values))} noValidate>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarCheck className="size-4 text-primary-text" aria-hidden="true" />
                Tạo lịch hẹn mới
              </CardTitle>
              <CardDescription>
                Thiết bị gia đình là tùy chọn — bạn vẫn có thể đặt lịch mà không cần chọn thiết bị.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {selectedService ? (
                <div className="flex flex-wrap items-center gap-3.5 rounded-lg border border-border bg-surface-secondary p-3.5">
                  <MediaFrame
                    src={resolveServiceImage(selectedService)}
                    alt={selectedService.name}
                    aspect="16/10"
                    fit="cover"
                    kind="service"
                    className="w-24 shrink-0 rounded-md border border-border"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-foreground">{selectedService.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {[
                        selectedService.providerName,
                        formatDurationMinutes(selectedService.estimatedDurationMinutes),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  </div>
                  <p className="text-sm font-bold text-primary-text tabular-nums">
                    {formatServicePrice(selectedService)}
                  </p>
                </div>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Label htmlFor="bk-address">Địa chỉ thực hiện</Label>
                    <button
                      type="button"
                      onClick={() => setAddrDialogOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary-text hover:underline"
                    >
                      <Plus className="size-3" aria-hidden="true" />
                      Thêm địa chỉ
                    </button>
                  </div>
                  <NativeSelect
                    id="bk-address"
                    aria-invalid={Boolean(errors.addressId)}
                    {...form.register("addressId")}
                  >
                    <NativeSelectOption value="">Chọn địa chỉ</NativeSelectOption>
                    {addresses.map((a) => (
                      <NativeSelectOption key={a.id} value={a.id}>
                        {a.formattedAddress || a.label || a.id}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                  {errors.addressId ? (
                    <p className="text-xs text-destructive-text">{errors.addressId.message}</p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bk-start">Thời gian mong muốn</Label>
                  <Input
                    id="bk-start"
                    type="datetime-local"
                    aria-invalid={Boolean(errors.startLocal)}
                    {...form.register("startLocal")}
                  />
                  {errors.startLocal ? (
                    <p className="text-xs text-destructive-text">{errors.startLocal.message}</p>
                  ) : null}
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bk-device">Thiết bị (tùy chọn)</Label>
                  <NativeSelect id="bk-device" {...form.register("deviceId")}>
                    <NativeSelectOption value="">Không chọn thiết bị</NativeSelectOption>
                    {devices.map((d) => (
                      <NativeSelectOption key={d.id} value={d.id}>
                        {d.name || `${d.brand ?? ""} ${d.model ?? ""}`.trim()}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bk-notes">Ghi chú tình trạng</Label>
                  <Input
                    id="bk-notes"
                    placeholder="Mô tả ngắn vấn đề..."
                    aria-invalid={Boolean(errors.notes)}
                    {...form.register("notes")}
                  />
                  {errors.notes ? (
                    <p className="text-xs text-destructive-text">{errors.notes.message}</p>
                  ) : null}
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button type="submit" loading={createMut.isPending}>
                {createMut.isPending ? "Đang gửi..." : "Xác nhận đặt lịch"}
              </Button>
            </CardFooter>
          </form>
        </Card>
      ) : null}

      {/* Status Filter Tabs + Search */}
      <div
        role="tablist"
        aria-label="Lọc lịch hẹn theo trạng thái"
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5"
      >
        {BOOKING_TABS.map((tab) => {
          const active = statusTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setStatusTab(tab.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <span>{tab.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-surface-secondary text-muted-foreground"
                )}
              >
                {bookingCounts[tab.id]}
              </span>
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
            placeholder="Tìm theo mã lịch hẹn, tên dịch vụ, nhà cung cấp..."
            className="pl-9 bg-surface"
          />
        </div>
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState
          title="Không thể tải lịch hẹn"
          message="Vui lòng kiểm tra kết nối và thử lại."
          onRetry={() => refetch()}
        />
      ) : filteredBookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title={hasBookingFilter ? "Không có lịch hẹn phù hợp bộ lọc" : "Chưa có lịch hẹn dịch vụ"}
          description={
            hasBookingFilter
              ? "Thử đổi trạng thái hoặc xóa từ khóa tìm kiếm."
              : "Bạn chưa đặt lịch dịch vụ nào. Khám phá danh mục dịch vụ HomeCare để bắt đầu."
          }
          action={
            hasBookingFilter ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setStatusTab("ALL");
                  setSearchQuery("");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : (
              <Button asChild size="sm">
                <Link href="/services">Xem dịch vụ</Link>
              </Button>
            )
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filteredBookings.map((bk) => (
            <Card key={bk.id}>
              <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={bk.status} domain="booking" />
                    <span className="font-mono text-xs text-muted-foreground">
                      {bk.bookingCode || bk.id.slice(0, 8)}
                    </span>
                  </div>
                  <Link
                    href={`/bookings/${bk.id}`}
                    className="font-semibold text-foreground hover:text-primary-text"
                  >
                    {bk.serviceName || "Dịch vụ HomeCare"}
                  </Link>
                  <p className="text-xs text-muted-foreground">
                    {bk.preferredStart
                      ? formatDateTime(bk.preferredStart)
                      : "Chưa xếp giờ"}{" "}
                    · {formatVnd(bk.totalAmount ?? bk.quotedAmount ?? bk.quotedPrice)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button asChild size="sm" variant="ghost">
                    <Link href={`/bookings/${bk.id}`}>Chi tiết →</Link>
                  </Button>
                  {bk.status === "COMPLETED_PENDING_ACCEPTANCE" ? (
                    <Button
                      size="sm"
                      onClick={() => acceptMut.mutate({ id: bk.id, version: bk.version })}
                      disabled={acceptMut.isPending}
                    >
                      <CheckCircle2 data-icon="inline-start" />
                      Nghiệm thu
                    </Button>
                  ) : null}
                  {["PENDING", "REQUESTED", "ASSIGNED", "CONFIRMED"].includes(bk.status) ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => cancelMut.mutate({ id: bk.id, version: bk.version })}
                      disabled={cancelMut.isPending}
                    >
                      <XCircle data-icon="inline-start" />
                      Hủy lịch
                    </Button>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AddressFormDialog
        open={addrDialogOpen}
        onOpenChange={setAddrDialogOpen}
        onSaved={(saved) => {
          form.setValue("addressId", saved.id, { shouldValidate: true });
        }}
      />
    </div>
  );
}

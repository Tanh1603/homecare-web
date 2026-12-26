"use client";

import * as React from "react";
import Link from "next/link";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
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

export function CustomerBookingsView({ initialServiceId }: { initialServiceId?: string }) {
  const queryClient = useQueryClient();
  const { data: bookings = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["customer-bookings"],
    queryFn: () => customerClientApi.listBookings(),
    refetchOnWindowFocus: true,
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

  const defaultAddressId = (addresses.find((a) => a.isDefault) ?? addresses[0])?.id || "";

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
      const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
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

  return (
    <div className="flex flex-col gap-6">
      {initialServiceId ? (
        <Card className="border-primary/40">
          <form onSubmit={form.handleSubmit((values) => createMut.mutate(values))} noValidate>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <CalendarCheck className="size-4 text-primary" aria-hidden="true" />
                Tạo lịch hẹn mới
              </CardTitle>
              <CardDescription>
                Thiết bị gia đình là tùy chọn — bạn vẫn có thể đặt lịch mà không cần chọn thiết bị.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="bk-address">Địa chỉ thực hiện</Label>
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
                    <p className="text-xs text-destructive">{errors.addressId.message}</p>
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
                    <p className="text-xs text-destructive">{errors.startLocal.message}</p>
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
                    <p className="text-xs text-destructive">{errors.notes.message}</p>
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

      <div className="flex justify-end">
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
      ) : bookings.length === 0 ? (
        <EmptyState
          icon={CalendarCheck}
          title="Chưa có lịch hẹn dịch vụ"
          description="Bạn chưa đặt lịch dịch vụ nào. Khám phá danh mục dịch vụ HomeCare để bắt đầu."
          action={
            <Button asChild size="sm">
              <Link href="/services">Xem dịch vụ</Link>
            </Button>
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {bookings.map((bk) => (
            <Card key={bk.id}>
              <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={bk.status} domain="booking" />
                    <span className="font-mono text-xs text-muted-foreground">
                      {bk.bookingCode || bk.id.slice(0, 8)}
                    </span>
                  </div>
                  <p className="font-semibold">{bk.serviceName || "Dịch vụ HomeCare"}</p>
                  <p className="text-xs text-muted-foreground">
                    {bk.preferredStart
                      ? new Date(bk.preferredStart).toLocaleString("vi-VN")
                      : "Chưa xếp giờ"}{" "}
                    · {formatVnd(bk.totalAmount ?? bk.quotedAmount)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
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
                  {["PENDING", "REQUESTED", "ASSIGNED", "ACCEPTED"].includes(bk.status) ? (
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
    </div>
  );
}

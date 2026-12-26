"use client";

import * as React from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, CheckCircle2, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { formatVnd } from "@/features/storefront/lib/format";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";

export function CustomerBookingsView({ initialServiceId }: { initialServiceId?: string }) {
  const queryClient = useQueryClient();
  const { data: bookings = [], isLoading, refetch, isFetching } = useQuery({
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

  const [addressId, setAddressId] = React.useState("");
  const [deviceId, setDeviceId] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [startLocal, setStartLocal] = React.useState("");

  const effectiveAddressId =
    addressId || (addresses.find((a) => a.isDefault) ?? addresses[0])?.id || "";

  const createMut = useMutation({
    mutationFn: async () => {
      if (!initialServiceId || !effectiveAddressId || !startLocal) {
        throw new Error("Vui lòng chọn địa chỉ và thời gian hẹn");
      }
      const start = new Date(startLocal);
      const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
      return customerClientApi.createBooking({
        serviceId: initialServiceId,
        serviceAddressId: effectiveAddressId,
        preferredStart: start.toISOString(),
        preferredEnd: end.toISOString(),
        deviceId: deviceId || null,
        notes: notes.trim() || undefined,
        clientRequestId: `web-bk-${crypto.randomUUID()}`,
      });
    },
    onSuccess: () => {
      toast.success("Đặt lịch dịch vụ thành công");
      void queryClient.invalidateQueries({ queryKey: ["customer-bookings"] });
    },
    onError: (err) => toast.error(err instanceof Error ? err.message : "Không thể đặt lịch"),
  });

  const acceptMut = useMutation({
    mutationFn: ({ id, version }: { id: string; version?: number }) => customerClientApi.acceptCompletion(id, version),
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

  return (
    <div className="space-y-6">
      {initialServiceId ? (
        <section className="rounded-xl border border-primary/40 bg-surface p-5">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <CalendarCheck className="size-4 text-primary" />
            Tạo lịch hẹn mới
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bk-address">Địa chỉ thực hiện</Label>
              <select
                id="bk-address"
                value={effectiveAddressId}
                onChange={(e) => setAddressId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Chọn địa chỉ</option>
                {addresses.map((a) => (
                  <option key={a.id} value={a.id}>{a.formattedAddress || a.label || a.id}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bk-start">Thời gian mong muốn</Label>
              <Input id="bk-start" type="datetime-local" value={startLocal} onChange={(e) => setStartLocal(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bk-device">Thiết bị (tùy chọn)</Label>
              <select
                id="bk-device"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="">Không chọn thiết bị</option>
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>{d.name || `${d.brand ?? ""} ${d.model ?? ""}`}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="bk-notes">Ghi chú tình trạng</Label>
              <Input id="bk-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Mô tả ngắn vấn đề..." />
            </div>
          </div>
          <Button className="mt-4" onClick={() => createMut.mutate()} disabled={createMut.isPending}>
            {createMut.isPending ? "Đang gửi..." : "Xác nhận đặt lịch"}
          </Button>
        </section>
      ) : null}

      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải lịch hẹn…</p>
      ) : bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center text-sm text-muted-foreground">
          Bạn chưa có lịch hẹn dịch vụ nào.
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((bk) => (
            <div key={bk.id} className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <Badge variant="secondary">{bk.status}</Badge>
                  <span className="text-xs text-muted-foreground">{bk.bookingCode || bk.id.slice(0, 8)}</span>
                </div>
                <p className="mt-2 font-semibold">{bk.serviceName || "Dịch vụ HomeCare"}</p>
                <p className="text-xs text-muted-foreground">
                  {bk.preferredStart ? new Date(bk.preferredStart).toLocaleString("vi-VN") : "Chưa xếp giờ"} · {formatVnd(bk.totalAmount ?? bk.quotedAmount)}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {bk.status === "COMPLETION_SUBMITTED" ? (
                  <Button size="sm" onClick={() => acceptMut.mutate({ id: bk.id, version: bk.version })} disabled={acceptMut.isPending}>
                    <CheckCircle2 className="size-3.5" /> Nghiệm thu
                  </Button>
                ) : null}
                {["PENDING", "REQUESTED", "ASSIGNED", "ACCEPTED"].includes(bk.status) ? (
                  <Button size="sm" variant="outline" onClick={() => cancelMut.mutate({ id: bk.id, version: bk.version })} disabled={cancelMut.isPending}>
                    <XCircle className="size-3.5" /> Hủy lịch
                  </Button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

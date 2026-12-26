"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, MapPin, RefreshCw, User } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";
import { Badge } from "@/shared/ui/badge";

export function CustomerAccountView({
  email,
  roles,
}: {
  email: string;
  roles: string[];
}) {
  const queryClient = useQueryClient();

  const { data: addresses = [], isLoading: addrLoading } = useQuery({
    queryKey: ["customer-addresses"],
    queryFn: () => customerClientApi.listAddresses(),
  });

  const {
    data: notifications = [],
    isLoading: notifLoading,
    refetch: refetchNotif,
    isFetching: notifFetching,
  } = useQuery({
    queryKey: ["customer-notifications"],
    queryFn: () => customerClientApi.listNotifications(),
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => customerClientApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["customer-notifications"] });
    },
    onError: () => toast.error("Không thể cập nhật trạng thái thông báo"),
  });

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-border bg-surface p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="size-5" />
            </div>
            <div>
              <p className="font-semibold">{email || "Khách hàng HomeCare"}</p>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {roles.length > 0 ? roles.map((r) => (
                  <Badge key={r} variant="secondary">{r}</Badge>
                )) : <Badge variant="secondary">CUSTOMER</Badge>}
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
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold">
          <MapPin className="size-4 text-primary" />
          Sổ địa chỉ
        </h2>
        {addrLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Đang tải địa chỉ…</p>
        ) : addresses.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Chưa có địa chỉ được lưu.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {addresses.map((a) => (
              <li key={a.id} className="rounded-lg border border-border/70 p-3 text-sm">
                <div className="flex items-center gap-2">
                  <span className="font-medium">{a.label || a.recipientName || "Địa chỉ"}</span>
                  {a.isDefault ? <Badge variant="secondary">Mặc định</Badge> : null}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {a.formattedAddress || `${a.wardName ?? ""} ${a.provinceName ?? ""}`.trim() || a.id}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-xl border border-border bg-surface p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Bell className="size-4 text-primary" />
            Thông báo
          </h2>
          <Button size="sm" variant="outline" onClick={() => refetchNotif()} disabled={notifFetching}>
            <RefreshCw className={`size-3.5 ${notifFetching ? "animate-spin" : ""}`} />
            Làm mới
          </Button>
        </div>

        {notifLoading ? (
          <p className="mt-3 text-sm text-muted-foreground">Đang tải thông báo…</p>
        ) : notifications.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">Chưa có thông báo nào.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border">
            {notifications.map((n) => (
              <li key={n.id} className="flex items-start justify-between gap-4 py-3 text-sm">
                <div>
                  <p className={n.read ? "text-muted-foreground" : "font-semibold"}>
                    {n.title || "Thông báo HomeCare"}
                  </p>
                  {n.message ? (
                    <p className="mt-0.5 text-xs text-muted-foreground">{n.message}</p>
                  ) : null}
                </div>
                {!n.read ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => markReadMut.mutate(n.id)}
                    disabled={markReadMut.isPending}
                  >
                    <Check className="size-3.5" />
                    Đã đọc
                  </Button>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

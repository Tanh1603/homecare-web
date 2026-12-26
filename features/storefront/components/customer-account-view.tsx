"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, MapPin, RefreshCw, User } from "lucide-react";
import { toast } from "sonner";
import { formatRoleLabel } from "@/shared/auth/roles";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { Skeleton } from "@/shared/ui/skeleton";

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
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
          <div className="flex items-center gap-3">
            <div className="flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary">
              <User className="size-5" aria-hidden="true" />
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-semibold">{email || "Khách hàng HomeCare"}</p>
              <div className="flex flex-wrap gap-1.5">
                {roles.length > 0 ? (
                  roles.map((r) => (
                    <Badge key={r} variant="secondary">
                      {formatRoleLabel(r)}
                    </Badge>
                  ))
                ) : (
                  <Badge variant="secondary">{formatRoleLabel("CUSTOMER")}</Badge>
                )}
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MapPin className="size-4 text-primary" aria-hidden="true" />
            Sổ địa chỉ
          </CardTitle>
        </CardHeader>
        <CardContent>
          {addrLoading ? (
            <Skeleton className="h-20 w-full rounded-lg" />
          ) : addresses.length === 0 ? (
            <EmptyState
              icon={MapPin}
              title="Chưa có địa chỉ"
              description="Thêm địa chỉ để đặt dịch vụ và giao hàng nhanh hơn."
            />
          ) : (
            <ul className="flex flex-col gap-2.5">
              {addresses.map((a) => (
                <li key={a.id} className="rounded-lg border border-border p-3 text-sm">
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="size-4 text-primary" aria-hidden="true" />
            Thông báo
          </CardTitle>
          <Button size="sm" variant="outline" onClick={() => refetchNotif()} disabled={notifFetching}>
            <RefreshCw data-icon="inline-start" className={notifFetching ? "animate-spin" : undefined} />
            Làm mới
          </Button>
        </CardHeader>
        <CardContent>
          {notifLoading ? (
            <Skeleton className="h-24 w-full rounded-lg" />
          ) : notifications.length === 0 ? (
            <EmptyState
              icon={Bell}
              title="Chưa có thông báo"
              description="Các cập nhật về đơn hàng và lịch hẹn sẽ hiển thị tại đây."
            />
          ) : (
            <ul className="divide-y divide-border">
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
                      <Check data-icon="inline-start" />
                      Đã đọc
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { customerClientApi } from "@/features/storefront/api/storefront.client";
import { Button } from "@/shared/ui/button";

export function TechnicianNotificationsView() {
  const queryClient = useQueryClient();
  const { data: notifications = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-notifications"],
    queryFn: () => customerClientApi.listNotifications(),
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => customerClientApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["technician-notifications"] });
    },
    onError: () => toast.error("Không thể đánh dấu đã đọc"),
  });

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải thông báo…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">Không thể tải thông báo.</p>
      ) : notifications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center space-y-2">
          <Bell className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chưa có thông báo nào.</p>
        </div>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-surface px-4">
          {notifications.map((n) => (
            <li key={n.id} className="flex items-start justify-between gap-4 py-3.5 text-sm">
              <div>
                <p className={n.read ? "text-muted-foreground" : "font-semibold"}>
                  {n.title || "Thông báo công việc"}
                </p>
                {n.message ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">{n.message}</p>
                ) : null}
              </div>
              {!n.read ? (
                <Button size="sm" variant="ghost" onClick={() => markReadMut.mutate(n.id)}>
                  <Check className="size-3.5" />
                  Đã đọc
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

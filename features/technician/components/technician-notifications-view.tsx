"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Check, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

export function TechnicianNotificationsView() {
  const queryClient = useQueryClient();
  const { data: notifications = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-notifications"],
    queryFn: () => technicianClientApi.listNotifications(),
  });

  const markReadMut = useMutation({
    mutationFn: (id: string) => technicianClientApi.markNotificationRead(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["technician-notifications"] });
    },
    onError: () => toast.error("Không thể đánh dấu đã đọc"),
  });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState title="Không thể tải thông báo" onRetry={() => refetch()} />
      ) : notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Chưa có thông báo"
          description="Thông báo điều phối và cập nhật lịch làm việc sẽ xuất hiện tại đây."
        />
      ) : (
        <Card>
          <CardContent className="py-2">
            <ul className="divide-y divide-border">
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
                      <Check data-icon="inline-start" />
                      Đã đọc
                    </Button>
                  ) : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

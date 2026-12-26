"use client";

import { useQuery } from "@tanstack/react-query";
import { Calendar, RefreshCw } from "lucide-react";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { formatDateTime } from "@/shared/lib/utils";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

export function TechnicianScheduleView() {
  const { data: requests = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-schedule-requests"],
    queryFn: () => technicianClientApi.listScheduleRequests(),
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
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState title="Không thể tải lịch làm việc" onRetry={() => refetch()} />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={Calendar}
          title="Chưa có yêu cầu đổi lịch"
          description="Các yêu cầu nghỉ phép hoặc thay đổi ca làm sẽ hiển thị tại đây."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {requests.map((req) => (
            <Card key={req.id}>
              <CardContent className="flex items-center justify-between gap-4 py-4">
                <div className="flex flex-col gap-1.5">
                  <StatusBadge status={req.status} />
                  <p className="text-sm font-medium">{req.reason || "Yêu cầu điều chỉnh lịch"}</p>
                  {req.createdAt ? (
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(req.createdAt)}
                    </p>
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

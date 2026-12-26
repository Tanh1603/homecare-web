"use client";

import { useQuery } from "@tanstack/react-query";
import { Calendar, RefreshCw } from "lucide-react";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

export function TechnicianScheduleView() {
  const { data: requests = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-schedule-requests"],
    queryFn: () => technicianClientApi.listScheduleRequests(),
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
        <p className="text-sm text-muted-foreground">Đang tải yêu cầu lịch làm việc…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">Không thể tải lịch làm việc.</p>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center space-y-2">
          <Calendar className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chưa có yêu cầu thay đổi lịch làm việc nào.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <div key={req.id} className="rounded-xl border border-border bg-surface p-4 flex items-center justify-between gap-4">
              <div>
                <Badge variant="secondary">{req.status}</Badge>
                <p className="mt-2 text-sm font-medium">{req.reason || "Yêu cầu điều chỉnh lịch"}</p>
                {req.createdAt ? (
                  <p className="text-xs text-muted-foreground">
                    {new Date(req.createdAt).toLocaleString("vi-VN")}
                  </p>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

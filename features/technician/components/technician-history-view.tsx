"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { formatDateTime } from "@/shared/lib/utils";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

export function TechnicianHistoryView() {
  const { data: jobs = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-jobs"],
    queryFn: () => technicianClientApi.listJobs(),
  });

  const completed = jobs.filter((j) => ["COMPLETED", "CANCELLED"].includes(j.status));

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
        <ErrorState title="Không thể tải lịch sử công việc" onRetry={() => refetch()} />
      ) : completed.length === 0 ? (
        <EmptyState
          icon={History}
          title="Chưa có công việc hoàn tất"
          description="Lịch sử các ca đã hoàn thành hoặc đã hủy sẽ hiển thị tại đây."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {completed.map((job) => (
            <Link key={job.id} href={`/technician/jobs/${job.id}`} className="block">
              <Card className="transition-colors hover:border-primary/50">
                <CardContent className="flex items-center justify-between gap-4 py-4">
                  <div className="flex flex-col gap-1.5">
                    <StatusBadge status={job.status} domain="booking" />
                    <p className="font-semibold">{job.serviceName || "Công việc HomeCare"}</p>
                    <p className="text-xs text-muted-foreground">
                      {job.preferredStart ? formatDateTime(job.preferredStart) : "—"}
                    </p>
                  </div>
                  <span className="text-xs text-primary">Xem →</span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

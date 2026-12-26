"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { History, RefreshCw } from "lucide-react";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

export function TechnicianHistoryView() {
  const { data: jobs = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-jobs"],
    queryFn: () => technicianClientApi.listJobs(),
  });

  const completed = jobs.filter((j) => ["COMPLETED", "CANCELLED"].includes(j.status));

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải lịch sử công việc…</p>
      ) : isError ? (
        <p className="text-sm text-destructive">Không thể tải lịch sử công việc.</p>
      ) : completed.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center space-y-2">
          <History className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chưa có công việc hoàn tất nào.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {completed.map((job) => (
            <Link
              key={job.id}
              href={`/technician/jobs/${job.id}`}
              className="flex items-center justify-between gap-4 rounded-xl border border-border bg-surface p-4 hover:border-primary/50"
            >
              <div>
                <Badge variant="secondary">{job.status}</Badge>
                <p className="mt-2 font-semibold">{job.serviceName || "Công việc HomeCare"}</p>
                <p className="text-xs text-muted-foreground">
                  {job.preferredStart ? new Date(job.preferredStart).toLocaleString("vi-VN") : "—"}
                </p>
              </div>
              <span className="text-xs text-primary">Xem →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

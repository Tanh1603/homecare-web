"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Briefcase, RefreshCw } from "lucide-react";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

const FILTERS = [
  { id: "ALL", label: "Tất cả" },
  { id: "PENDING", label: "Đề nghị mới" },
  { id: "ACTIVE", label: "Đang xử lý" },
  { id: "COMPLETED", label: "Hoàn tất" },
] as const;

export function TechnicianDashboardView() {
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number]["id"]>("ALL");
  const { data: jobs = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-jobs"],
    queryFn: () => technicianClientApi.listJobs(),
    refetchOnWindowFocus: true,
  });

  const filtered = React.useMemo(() => {
    if (filter === "ALL") return jobs;
    if (filter === "PENDING") {
      return jobs.filter((j) => ["OFFERED", "PENDING", "ASSIGNED"].includes(j.status));
    }
    if (filter === "ACTIVE") {
      return jobs.filter((j) => ["ACCEPTED", "IN_PROGRESS", "WAITING_FOR_PARTS", "COMPLETION_SUBMITTED"].includes(j.status));
    }
    return jobs.filter((j) => ["COMPLETED", "CANCELLED"].includes(j.status));
  }, [jobs, filter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((item) => (
            <Button
              key={item.id}
              size="sm"
              variant={filter === item.id ? "default" : "outline"}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Đang tải danh sách công việc…</p>
      ) : isError ? (
        <div className="rounded-xl border border-destructive/40 bg-surface p-6 text-center space-y-2">
          <p className="text-sm text-destructive">Không thể tải công việc.</p>
          <Button size="sm" variant="outline" onClick={() => refetch()}>Thử lại</Button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center space-y-2">
          <Briefcase className="mx-auto size-8 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">Chưa có công việc nào trong mục này.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((job) => (
            <Link
              key={job.id}
              href={`/technician/jobs/${job.id}`}
              className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 transition-colors hover:border-primary/50 sm:flex-row sm:items-center sm:justify-between"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{job.status}</Badge>
                  <span className="text-xs text-muted-foreground">
                    {job.bookingCode || job.id.slice(0, 8)}
                  </span>
                </div>
                <p className="mt-2 font-semibold">{job.serviceName || "Công việc sửa chữa"}</p>
                <p className="text-xs text-muted-foreground">
                  {job.preferredStart
                    ? new Date(job.preferredStart).toLocaleString("vi-VN")
                    : "Chưa xếp giờ"}
                  {job.notes ? ` · ${job.notes}` : ""}
                </p>
              </div>
              <span className="text-xs font-medium text-primary">Mở chi tiết →</span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

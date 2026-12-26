"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, Power, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { formatDateTime } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Skeleton } from "@/shared/ui/skeleton";

const FILTERS = [
  { id: "ALL", label: "Tất cả" },
  { id: "PENDING", label: "Đề nghị mới" },
  { id: "ACTIVE", label: "Đang xử lý" },
  { id: "COMPLETED", label: "Hoàn tất" },
] as const;

export function TechnicianDashboardView() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = React.useState<(typeof FILTERS)[number]["id"]>("ALL");

  const { data: profile } = useQuery({
    queryKey: ["technician-profile"],
    queryFn: () => technicianClientApi.getProfile(),
  });

  const { data: jobs = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-jobs"],
    queryFn: () => technicianClientApi.listJobs(),
    refetchOnWindowFocus: true,
  });

  const onlineMut = useMutation({
    mutationFn: (nextOnline: boolean) => technicianClientApi.updateOnlineStatus(nextOnline),
    onSuccess: (_res, nextOnline) => {
      toast.success(nextOnline ? "Đã bật trạng thái trực tuyến" : "Đã chuyển sang ngoại tuyến");
      void queryClient.invalidateQueries({ queryKey: ["technician-profile"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái trực tuyến"),
  });

  const isOnline = Boolean(profile?.isOnline);

  const filtered = React.useMemo(() => {
    if (filter === "ALL") return jobs;
    if (filter === "PENDING") {
      return jobs.filter((j) => ["OFFERED", "PENDING", "ASSIGNED"].includes(j.status));
    }
    if (filter === "ACTIVE") {
      return jobs.filter((j) =>
        ["ACCEPTED", "IN_PROGRESS", "WAITING_FOR_PARTS", "COMPLETION_SUBMITTED"].includes(j.status)
      );
    }
    return jobs.filter((j) => ["COMPLETED", "CANCELLED"].includes(j.status));
  }, [jobs, filter]);

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-2.5">
            <Badge variant={isOnline ? "default" : "secondary"}>
              {isOnline ? "Đang trực tuyến" : "Ngoại tuyến"}
            </Badge>
            <span className="text-xs text-muted-foreground">
              {isOnline
                ? "Bạn đang sẵn sàng nhận điều phối công việc mới."
                : "Bật trực tuyến để nhận đề nghị công việc."}
            </span>
          </div>
          <Button
            size="sm"
            variant={isOnline ? "outline" : "default"}
            onClick={() => onlineMut.mutate(!isOnline)}
            disabled={onlineMut.isPending}
          >
            <Power data-icon="inline-start" />
            {onlineMut.isPending
              ? "Đang cập nhật..."
              : isOnline
                ? "Chuyển ngoại tuyến"
                : "Bật trực tuyến"}
          </Button>
        </CardContent>
      </Card>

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
          <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
          Làm mới
        </Button>
      </div>

      {isLoading ? (
        <div className="flex flex-col gap-3">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState title="Không thể tải công việc" onRetry={() => refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="Chưa có công việc nào"
          description="Không có công việc phù hợp trong mục lọc này."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((job) => (
            <Link key={job.id} href={`/technician/jobs/${job.id}`} className="block">
              <Card className="transition-colors hover:border-primary/50">
                <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={job.status} domain="booking" />
                      <span className="font-mono text-xs text-muted-foreground">
                        {job.bookingCode || job.id.slice(0, 8)}
                      </span>
                    </div>
                    <p className="font-semibold">{job.serviceName || "Công việc sửa chữa"}</p>
                    <p className="text-xs text-muted-foreground">
                      {job.preferredStart
                        ? formatDateTime(job.preferredStart)
                        : "Chưa xếp giờ"}
                      {job.notes ? ` · ${job.notes}` : ""}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-primary">Mở chi tiết →</span>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

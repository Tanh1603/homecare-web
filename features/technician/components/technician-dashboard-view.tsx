"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Briefcase, Clock, MapPin, Power, RefreshCw, Search } from "lucide-react";
import { toast } from "sonner";
import {
  technicianClientApi,
  type TechnicianBookingSummary,
} from "@/features/technician/api/technician.http";
import { cn, formatDateTime } from "@/shared/lib/utils";
import { Badge } from "@/shared/ui/badge";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

type TechFilterTab = "ALL" | "OFFERED" | "ACTIVE" | "PENDING_ACCEPTANCE" | "COMPLETED";

const FILTERS: Array<{ id: TechFilterTab; label: string }> = [
  { id: "ALL", label: "Tất cả" },
  { id: "OFFERED", label: "Chờ nhận ca" },
  { id: "ACTIVE", label: "Đang xử lý" },
  { id: "PENDING_ACCEPTANCE", label: "Chờ nghiệm thu" },
  { id: "COMPLETED", label: "Hoàn tất" },
];

function matchesTechFilter(job: TechnicianBookingSummary, tab: TechFilterTab): boolean {
  if (tab === "ALL") return true;
  const st = job.status.toUpperCase();
  const assign = (job.assignmentStatus ?? "").toUpperCase();
  const isCommitted = assign === "COMMITTED";

  switch (tab) {
    case "OFFERED":
      return (
        assign === "OFFERED" ||
        assign === "PENDING" ||
        (st === "ASSIGNED" && !isCommitted)
      );
    case "ACTIVE":
      return (
        (st === "ASSIGNED" && isCommitted) ||
        ["IN_PROGRESS", "WAITING_FOR_PARTS", "CONFIRMED"].includes(st)
      );
    case "PENDING_ACCEPTANCE":
      return st === "COMPLETED_PENDING_ACCEPTANCE";
    case "COMPLETED":
      return ["COMPLETED", "ACCEPTED", "CANCELLED", "CLOSED_UNRESOLVED", "REJECTED"].includes(st);
    default:
      return true;
  }
}

export function TechnicianDashboardView() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = React.useState<TechFilterTab>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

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

  const counts = React.useMemo(() => {
    const c: Record<TechFilterTab, number> = {
      ALL: jobs.length,
      OFFERED: 0,
      ACTIVE: 0,
      PENDING_ACCEPTANCE: 0,
      COMPLETED: 0,
    };
    for (const j of jobs) {
      for (const f of FILTERS) {
        if (f.id !== "ALL" && matchesTechFilter(j, f.id)) {
          c[f.id] += 1;
        }
      }
    }
    return c;
  }, [jobs]);

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobs.filter((job) => {
      if (!matchesTechFilter(job, filter)) return false;
      if (q) {
        const snap = job.addressSnapshot;
        const hay = [
          job.bookingCode,
          job.id,
          job.serviceName,
          job.requesterName,
          snap?.recipientName,
          snap?.formattedAddress,
          job.address,
          job.notes,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [jobs, filter, searchQuery]);

  const hasFilter = filter !== "ALL" || searchQuery.trim().length > 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Online Status Bar */}
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-2.5">
            <Badge variant={isOnline ? "success" : "secondary"}>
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
            <Power data-icon="inline-start" aria-hidden="true" />
            {onlineMut.isPending
              ? "Đang cập nhật..."
              : isOnline
                ? "Chuyển ngoại tuyến"
                : "Bật trực tuyến"}
          </Button>
        </CardContent>
      </Card>

      {/* Compact KPI Strip */}
      <div className="grid grid-cols-2 divide-y sm:grid-cols-4 sm:divide-y-0 sm:divide-x divide-border rounded-xl border border-border bg-surface">
        <div className="p-3.5 sm:p-4">
          <p className="text-xs text-muted-foreground">Chờ nhận ca</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{counts.OFFERED}</p>
        </div>
        <div className="p-3.5 sm:p-4">
          <p className="text-xs text-muted-foreground">Đang xử lý</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-primary-text">{counts.ACTIVE}</p>
        </div>
        <div className="p-3.5 sm:p-4">
          <p className="text-xs text-muted-foreground">Chờ nghiệm thu</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">
            {counts.PENDING_ACCEPTANCE}
          </p>
        </div>
        <div className="p-3.5 sm:p-4">
          <p className="text-xs text-muted-foreground">Hoàn tất</p>
          <p className="mt-1 text-2xl font-bold tabular-nums text-foreground">{counts.COMPLETED}</p>
        </div>
      </div>

      {/* Filter Tabs */}
      <div
        role="tablist"
        aria-label="Lọc công việc theo trạng thái"
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5"
      >
        {FILTERS.map((item) => {
          const active = filter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setFilter(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary text-primary-foreground shadow-2xs"
                  : "text-muted-foreground hover:bg-secondary hover:text-foreground"
              )}
            >
              <span>{item.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  active ? "bg-white/20 text-white" : "bg-surface-secondary text-muted-foreground"
                )}
              >
                {counts[item.id]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Search + Refresh */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Tìm theo mã ca, tên dịch vụ, địa chỉ, tên khách..."
            className="pl-9 bg-surface"
          />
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
          title={hasFilter ? "Không có công việc phù hợp bộ lọc" : "Chưa có công việc nào"}
          description={
            hasFilter
              ? "Thử đổi mục lọc hoặc xóa từ khóa tìm kiếm."
              : "Các ca được điều phối mới sẽ xuất hiện tại đây."
          }
          action={
            hasFilter ? (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Xóa bộ lọc
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((job) => {
            const addr =
              job.addressSnapshot?.formattedAddress ||
              [
                job.addressSnapshot?.addressLine,
                job.addressSnapshot?.wardName,
                job.addressSnapshot?.provinceName,
              ]
                .filter(Boolean)
                .join(", ") ||
              job.address ||
              null;
            return (
              <Link key={job.id} href={`/technician/jobs/${job.id}`} className="block">
                <Card className="transition-colors hover:border-primary/60">
                  <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={job.status} domain="booking" />
                        {job.assignmentStatus &&
                        !(
                          job.assignmentStatus === "UNASSIGNED" &&
                          (job.status === "ACCEPTED" || job.status === "COMPLETED")
                        ) ? (
                          <StatusBadge status={job.assignmentStatus} />
                        ) : null}
                        <span className="font-mono text-xs text-muted-foreground">
                          {job.bookingCode || job.id.slice(0, 8)}
                        </span>
                      </div>
                      <p className="font-semibold text-foreground">
                        {job.serviceName || "Công việc sửa chữa"}
                      </p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {job.preferredStart ? formatDateTime(job.preferredStart) : "Chưa xếp giờ"}
                        </span>
                        {addr ? (
                          <span className="inline-flex items-center gap-1 truncate max-w-md">
                            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{addr}</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-primary-text">
                      Mở chi tiết →
                    </span>
                  </CardContent>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}

"use client";

import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Clock, History, MapPin, RefreshCw, Search } from "lucide-react";
import { technicianClientApi } from "@/features/technician/api/technician.http";
import { cn, formatDateTime } from "@/shared/lib/utils";
import { StatusBadge } from "@/shared/ui/status-badge";
import { Button } from "@/shared/ui/button";
import { Card, CardContent } from "@/shared/ui/card";
import { EmptyState } from "@/shared/ui/empty-state";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Skeleton } from "@/shared/ui/skeleton";

type HistoryFilter = "ALL" | "DONE" | "CANCELLED";

const TERMINAL_STATUSES = new Set([
  "COMPLETED",
  "ACCEPTED",
  "CANCELLED",
  "CLOSED_UNRESOLVED",
  "REJECTED",
]);

export function TechnicianHistoryView() {
  const [tab, setTab] = React.useState<HistoryFilter>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");

  const { data: jobs = [], isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-jobs"],
    queryFn: () => technicianClientApi.listJobs(),
  });

  const historical = React.useMemo(
    () => jobs.filter((j) => TERMINAL_STATUSES.has(j.status.toUpperCase())),
    [jobs]
  );

  const doneCount = historical.filter((j) =>
    ["COMPLETED", "ACCEPTED"].includes(j.status.toUpperCase())
  ).length;
  const cancelledCount = historical.length - doneCount;

  const filtered = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return historical.filter((j) => {
      const st = j.status.toUpperCase();
      if (tab === "DONE" && !["COMPLETED", "ACCEPTED"].includes(st)) return false;
      if (tab === "CANCELLED" && ["COMPLETED", "ACCEPTED"].includes(st)) return false;
      if (q) {
        const hay = [
          j.bookingCode,
          j.id,
          j.serviceName,
          j.addressSnapshot?.formattedAddress,
          j.address,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [historical, tab, searchQuery]);

  return (
    <div className="flex flex-col gap-4">
      <div
        role="tablist"
        aria-label="Lọc lịch sử công việc"
        className="flex flex-wrap gap-1.5 rounded-xl border border-border bg-surface p-1.5"
      >
        {[
          { id: "ALL" as const, label: "Tất cả", count: historical.length },
          { id: "DONE" as const, label: "Đã hoàn thành", count: doneCount },
          { id: "CANCELLED" as const, label: "Đã hủy / Đóng", count: cancelledCount },
        ].map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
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
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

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
            placeholder="Tìm theo mã ca, tên dịch vụ, địa chỉ..."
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
          <Skeleton className="h-20 w-full rounded-xl" />
          <Skeleton className="h-20 w-full rounded-xl" />
        </div>
      ) : isError ? (
        <ErrorState title="Không thể tải lịch sử công việc" onRetry={() => refetch()} />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={History}
          title="Chưa có công việc hoàn tất"
          description="Lịch sử các ca đã hoàn thành, đã nghiệm thu hoặc đã hủy sẽ hiển thị tại đây."
        />
      ) : (
        <div className="flex flex-col gap-3">
          {filtered.map((job) => {
            const addr = job.addressSnapshot?.formattedAddress || job.address || null;
            return (
              <Link key={job.id} href={`/technician/jobs/${job.id}`} className="block">
                <Card className="transition-colors hover:border-primary/60">
                  <CardContent className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge status={job.status} domain="booking" />
                        <span className="font-mono text-xs text-muted-foreground">
                          {job.bookingCode || job.id.slice(0, 8)}
                        </span>
                      </div>
                      <p className="font-semibold">{job.serviceName || "Công việc HomeCare"}</p>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" aria-hidden="true" />
                          {job.preferredStart ? formatDateTime(job.preferredStart) : "—"}
                        </span>
                        {addr ? (
                          <span className="inline-flex items-center gap-1 truncate max-w-md">
                            <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                            <span className="truncate">{addr}</span>
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-semibold text-primary-text">Xem →</span>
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

"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Play, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";

export function TechnicianJobDetailView({ jobId }: { jobId: string }) {
  const queryClient = useQueryClient();
  const { data: job, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-job", jobId],
    queryFn: () => technicianClientApi.getJob(jobId),
    refetchOnWindowFocus: true,
  });

  const transitionMut = useMutation({
    mutationFn: ({ action, body }: { action: "accept" | "decline" | "start-work" | "complete"; body?: Record<string, unknown> }) =>
      technicianClientApi.transitionJob(jobId, action, body, job?.version),
    onSuccess: () => {
      toast.success("Đã cập nhật trạng thái công việc");
      void queryClient.invalidateQueries({ queryKey: ["technician-job", jobId] });
      void queryClient.invalidateQueries({ queryKey: ["technician-jobs"] });
    },
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái công việc"),
  });

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Đang tải chi tiết công việc…</p>;
  }

  if (isError || !job) {
    return (
      <div className="rounded-xl border border-destructive/40 bg-surface p-6 text-center space-y-3">
        <p className="text-sm text-destructive">Không tìm thấy công việc hoặc bạn không có quyền truy cập.</p>
        <Button asChild size="sm" variant="outline">
          <Link href="/technician">Quay lại danh sách</Link>
        </Button>
      </div>
    );
  }

  const canAcceptOrDecline = ["OFFERED", "ASSIGNED", "PENDING"].includes(job.status);
  const canStartWork = job.status === "ACCEPTED";
  const canComplete = job.status === "IN_PROGRESS";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{job.status}</Badge>
            <span className="font-mono text-xs text-muted-foreground">{job.bookingCode || job.id}</span>
          </div>
          <h2 className="text-lg font-bold">{job.serviceName || "Công việc HomeCare"}</h2>
          <p className="text-xs text-muted-foreground">
            Hẹn: {job.preferredStart ? new Date(job.preferredStart).toLocaleString("vi-VN") : "Chưa xếp giờ"}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
          <RefreshCw className={`size-3.5 ${isFetching ? "animate-spin" : ""}`} />
          Làm mới
        </Button>
      </div>

      <section className="rounded-xl border border-border bg-surface p-5 space-y-2 text-sm">
        <h3 className="font-semibold">Mô tả yêu cầu</h3>
        <p className="text-muted-foreground">{job.notes || "Khách hàng không để lại ghi chú bổ sung."}</p>
      </section>

      <section className="flex flex-wrap gap-2.5">
        {canAcceptOrDecline ? (
          <>
            <Button
              onClick={() => transitionMut.mutate({ action: "accept" })}
              disabled={transitionMut.isPending}
            >
              <CheckCircle2 className="size-4" />
              Nhận việc
            </Button>
            <Button
              variant="outline"
              onClick={() => transitionMut.mutate({ action: "decline", body: { reason: "Kỹ thuật viên từ chối từ Web" } })}
              disabled={transitionMut.isPending}
            >
              <XCircle className="size-4" />
              Từ chối
            </Button>
          </>
        ) : null}

        {canStartWork ? (
          <Button
            onClick={() => transitionMut.mutate({ action: "start-work" })}
            disabled={transitionMut.isPending}
          >
            <Play className="size-4" />
            Bắt đầu làm
          </Button>
        ) : null}

        {canComplete ? (
          <Button
            onClick={() => transitionMut.mutate({ action: "complete" })}
            disabled={transitionMut.isPending}
          >
            <CheckCircle2 className="size-4" />
            Gửi hoàn tất nghiệm thu
          </Button>
        ) : null}

        {!canAcceptOrDecline && !canStartWork && !canComplete ? (
          <p className="text-xs text-muted-foreground">
            Không có thao tác chuyển trạng thái nào khả dụng ở trạng thái hiện tại ({job.status}).
          </p>
        ) : null}
      </section>
    </div>
  );
}

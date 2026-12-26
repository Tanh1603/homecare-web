"use client";

import * as React from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, PauseCircle, Play, RefreshCw, XCircle } from "lucide-react";
import { toast } from "sonner";
import { technicianClientApi } from "@/features/storefront/api/storefront.client";
import { Badge } from "@/shared/ui/badge";
import { Button } from "@/shared/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/shared/ui/card";
import { ErrorState } from "@/shared/ui/error-state";
import { Input } from "@/shared/ui/input";
import { Label } from "@/shared/ui/label";
import { Skeleton } from "@/shared/ui/skeleton";

export function TechnicianJobDetailView({ jobId }: { jobId: string }) {
  const queryClient = useQueryClient();
  const [reasonNote, setReasonNote] = React.useState("");
  const [workSummary, setWorkSummary] = React.useState("");

  const { data: job, isLoading, isError, refetch, isFetching } = useQuery({
    queryKey: ["technician-job", jobId],
    queryFn: () => technicianClientApi.getJob(jobId),
    refetchOnWindowFocus: true,
  });

  function onTransitionSuccess(message: string) {
    toast.success(message);
    setReasonNote("");
    setWorkSummary("");
    void queryClient.invalidateQueries({ queryKey: ["technician-job", jobId] });
    void queryClient.invalidateQueries({ queryKey: ["technician-jobs"] });
  }

  function onTransitionError(err: unknown) {
    toast.error(err instanceof Error ? err.message : "Không thể cập nhật trạng thái công việc");
  }

  const acceptOfferMut = useMutation({
    mutationFn: () => technicianClientApi.acceptOffer(jobId, job?.version),
    onSuccess: () => onTransitionSuccess("Đã nhận công việc"),
    onError: onTransitionError,
  });

  const declineOfferMut = useMutation({
    mutationFn: () =>
      technicianClientApi.declineOffer(
        jobId,
        reasonNote.trim() || "Kỹ thuật viên từ chối từ Web",
        job?.version
      ),
    onSuccess: () => onTransitionSuccess("Đã từ chối đề nghị công việc"),
    onError: onTransitionError,
  });

  const startWorkMut = useMutation({
    mutationFn: () =>
      technicianClientApi.createWorkUpdate(
        jobId,
        { kind: "STARTED", note: reasonNote.trim() || "Bắt đầu thực hiện công việc từ Web" },
        job?.version
      ),
    onSuccess: () => onTransitionSuccess("Đã bắt đầu làm việc"),
    onError: onTransitionError,
  });

  const waitPartsMut = useMutation({
    mutationFn: () => {
      if (!reasonNote.trim()) {
        throw new Error("Vui lòng nhập lý do chờ linh kiện");
      }
      return technicianClientApi.markWaitingForParts(jobId, reasonNote.trim(), job?.version);
    },
    onSuccess: () => onTransitionSuccess("Đã chuyển sang trạng thái chờ linh kiện"),
    onError: onTransitionError,
  });

  const resumePartsMut = useMutation({
    mutationFn: () =>
      technicianClientApi.resumeFromParts(jobId, reasonNote.trim() || undefined, job?.version),
    onSuccess: () => onTransitionSuccess("Đã tiếp tục thực hiện công việc"),
    onError: onTransitionError,
  });

  const completeMut = useMutation({
    mutationFn: () => {
      if (!workSummary.trim()) {
        throw new Error("Vui lòng nhập tóm tắt công việc đã hoàn thành");
      }
      return technicianClientApi.submitCompletion(jobId, workSummary.trim(), job?.version);
    },
    onSuccess: () => onTransitionSuccess("Đã gửi hoàn tất để khách hàng nghiệm thu"),
    onError: onTransitionError,
  });

  const isBusy =
    acceptOfferMut.isPending ||
    declineOfferMut.isPending ||
    startWorkMut.isPending ||
    waitPartsMut.isPending ||
    resumePartsMut.isPending ||
    completeMut.isPending;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <Skeleton className="h-28 w-full rounded-xl" />
        <Skeleton className="h-32 w-full rounded-xl" />
      </div>
    );
  }

  if (isError || !job) {
    return (
      <ErrorState
        title="Không tìm thấy công việc"
        message="Công việc không tồn tại hoặc bạn không có quyền truy cập."
        onRetry={() => refetch()}
      />
    );
  }

  const canAcceptOrDecline = ["OFFERED", "ASSIGNED", "PENDING"].includes(job.status);
  const canStartWork = job.status === "ACCEPTED";
  const canWaitOrComplete = job.status === "IN_PROGRESS";
  const canResumeParts = job.status === "WAITING_FOR_PARTS";

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 py-5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-2">
              <Badge variant="secondary">{job.status}</Badge>
              <span className="font-mono text-xs text-muted-foreground">
                {job.bookingCode || job.id}
              </span>
            </div>
            <h2 className="text-lg font-bold">{job.serviceName || "Công việc HomeCare"}</h2>
            <p className="text-xs text-muted-foreground">
              Hẹn:{" "}
              {job.preferredStart
                ? new Date(job.preferredStart).toLocaleString("vi-VN")
                : "Chưa xếp giờ"}
            </p>
          </div>
          <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw data-icon="inline-start" className={isFetching ? "animate-spin" : undefined} />
            Làm mới
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Mô tả yêu cầu</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            {job.notes || "Khách hàng không để lại ghi chú bổ sung."}
          </p>
        </CardContent>
      </Card>

      {canAcceptOrDecline || canStartWork || canWaitOrComplete || canResumeParts ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cập nhật trạng thái</CardTitle>
            <CardDescription>
              Chỉ hiển thị các thao tác hợp lệ theo trạng thái hiện tại của công việc.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="tech-reason">Ghi chú / Lý do (dùng cho từ chối hoặc chờ linh kiện)</Label>
              <Input
                id="tech-reason"
                value={reasonNote}
                onChange={(e) => setReasonNote(e.target.value)}
                placeholder="VD: Đang chờ tụ Daikin 35uF từ kho..."
              />
            </div>

            {canWaitOrComplete ? (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="tech-summary">Tóm tắt hoàn thành (bắt buộc khi gửi nghiệm thu)</Label>
                <Input
                  id="tech-summary"
                  value={workSummary}
                  onChange={(e) => setWorkSummary(e.target.value)}
                  placeholder="VD: Đã vệ sinh và thay tụ điều hòa, chạy kiểm tra ổn định..."
                />
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2.5">
              {canAcceptOrDecline ? (
                <>
                  <Button onClick={() => acceptOfferMut.mutate()} disabled={isBusy}>
                    <CheckCircle2 data-icon="inline-start" />
                    Nhận việc
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => declineOfferMut.mutate()}
                    disabled={isBusy}
                  >
                    <XCircle data-icon="inline-start" />
                    Từ chối
                  </Button>
                </>
              ) : null}

              {canStartWork ? (
                <Button onClick={() => startWorkMut.mutate()} disabled={isBusy}>
                  <Play data-icon="inline-start" />
                  Bắt đầu làm
                </Button>
              ) : null}

              {canWaitOrComplete ? (
                <>
                  <Button onClick={() => completeMut.mutate()} disabled={isBusy}>
                    <CheckCircle2 data-icon="inline-start" />
                    Gửi hoàn tất nghiệm thu
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => waitPartsMut.mutate()}
                    disabled={isBusy}
                  >
                    <PauseCircle data-icon="inline-start" />
                    Chờ linh kiện
                  </Button>
                </>
              ) : null}

              {canResumeParts ? (
                <Button onClick={() => resumePartsMut.mutate()} disabled={isBusy}>
                  <Play data-icon="inline-start" />
                  Tiếp tục làm
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : (
        <p className="text-xs text-muted-foreground">
          Không có thao tác chuyển trạng thái nào khả dụng ở trạng thái hiện tại ({job.status}).
        </p>
      )}

      <div>
        <Button asChild size="sm" variant="outline">
          <Link href="/technician">← Quay lại danh sách công việc</Link>
        </Button>
      </div>
    </div>
  );
}
